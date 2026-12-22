# from driver.util import gc_info
import gc
from typing import Optional

import network
import uasyncio
import ure

from apiserver.response import Response
from webserver.util import CODE_TO_MESSAGE


class Request:
    def __init__(self, method, path, headers, body):
        self.method = method.upper()
        self.path = path.lower()
        self.headers = headers
        self.body = body

    def __repr__(self) -> str:
        return "{}({}, {}, {}, {})".format(
            self.__class__.__name__, self.method, self.path, self.headers, self.body
        )


class RequestError(Exception):
    def __init__(self, message, code):
        super().__init__(message)
        self.message = message
        self.code = code


class HTTPServer:
    backlog = 5
    end_line = "\r\n"
    # Browsers send 500+ bytes of headers, so they are limited separately.
    max_header_size = 2048
    max_body_size = 512
    request_timeout_ms = 5000
    wlan_check_ms = 1000
    wlan_retry_ms = 10000
    http_proto_regex = ure.compile(
        "^(GET|HEAD|POST|PUT|DELETE|CONNECT|OPTIONS|TRACE)\s(.*?)\sHTTP\/1\.1$"
    )

    def __init__(self, essid, password, port, handler, allowed_clients=()):
        self.essid = essid
        self.wlan: Optional[network.WLAN] = None
        self.password = password
        self.port = port
        self.handler = handler
        if isinstance(allowed_clients, str):
            allowed_clients = (allowed_clients,)
        # Addresses which may use the API, everyone if it is empty.
        self.allowed_clients = allowed_clients

    def start(self):
        return uasyncio.start_server(
            self.handle_request, "0.0.0.0", self.port, backlog=self.backlog
        )

    def __enter__(self):
        self.wlan = network.WLAN(network.STA_IF)
        self.wlan.active(True)
        return self

    def __exit__(self, *_):
        if self.wlan and self.wlan.isconnected():
            self.wlan.disconnect()

        return False

    async def keep_connected(self):
        connected = False
        while True:
            if self.wlan.isconnected():
                if not connected:
                    print("network config:", self.wlan.ifconfig())
                connected = True
                await uasyncio.sleep_ms(self.wlan_check_ms)
            else:
                connected = False
                print("connecting to network...")
                try:
                    self.wlan.connect(self.essid, self.password)
                except OSError as e:
                    # Raised while a previous attempt is still in progress.
                    print("network:", repr(e))
                await uasyncio.sleep_ms(self.wlan_retry_ms)

    def parse_request(self, request):
        splitted = request.split("{}{}".format(self.end_line, self.end_line), 1)
        headers = splitted[0]
        body = ""
        try:
            body = splitted[1]
        except IndexError:
            pass
        headers = headers.split(self.end_line)
        http_proto = headers.pop(0)
        match = self.http_proto_regex.search(http_proto)
        if not match:
            return None
        method = match.group(1)
        path = match.group(2)
        headers = {
            key.strip(): value.strip()
            for key, value in (header.split(":", 1) for header in headers)
        }
        del request
        return Request(method, path, headers, body)

    def content_length(self, headers) -> int:
        for key, value in headers.items():
            if key.lower() == "content-length":
                try:
                    length = int(value)
                except ValueError:
                    length = -1
                if length < 0:
                    raise RequestError("Invalid Content-Length", 400)
                if length > self.max_body_size:
                    raise RequestError("Payload Too Large", 413)
                return length
        return 0

    async def read_request(self, reader):
        # A single read() only returns what has arrived so far, which may be
        # less than the full request.
        separator = b"\r\n\r\n"
        data = b""
        while separator not in data:
            if len(data) >= self.max_header_size:
                raise RequestError("Request Header Fields Too Large", 431)
            chunk = await reader.read(self.max_header_size - len(data))
            if not chunk:
                raise RequestError("Incomplete request", 400)
            data += chunk
        head, body = data.split(separator, 1)
        try:
            request = self.parse_request(head.decode("utf8"))
        except ValueError:
            raise RequestError("Malformed request", 400)
        if request is None:
            return None
        length = self.content_length(request.headers)
        while len(body) < length:
            chunk = await reader.read(length - len(body))
            if not chunk:
                raise RequestError("Incomplete request", 400)
            body += chunk
        try:
            request.body = body[:length].decode("utf8")
        except ValueError:
            raise RequestError("Malformed request", 400)
        return request

    def check_client(self, writer):
        if self.allowed_clients:
            address = writer.get_extra_info("peername")[0]
            if address not in self.allowed_clients:
                print("rejected client", address)
                raise RequestError("Forbidden", 403)

    async def discard_input(self, reader):
        # Closing a socket with unread data resets the connection, so the client
        # may never see the error response.
        try:
            for _ in range(16):
                if not await uasyncio.wait_for_ms(reader.read(512), 100):
                    return
        except uasyncio.TimeoutError:
            pass

    async def handle_request(self, reader, writer):
        rejected = False
        try:
            try:
                self.check_client(writer)
                request = await uasyncio.wait_for_ms(
                    self.read_request(reader), self.request_timeout_ms
                )
                response = self.handler.handle(request)
                if request is not None:
                    # Headers may contain credentials and are not logged.
                    print(request.method, request.path, response.code)
            except uasyncio.TimeoutError:
                response = Response({"error": "Request Timeout", "code": 408}, 408)
            except RequestError as e:
                rejected = True
                response = Response({"error": e.message, "code": e.code}, e.code)
            await writer.awrite(
                "HTTP/1.1 {} {}{}".format(
                    response.code, CODE_TO_MESSAGE(response.code), self.end_line
                )
            )
            for key, value in response.headers.items():
                await writer.awrite("{}: {}{}".format(key, value, self.end_line))
            await writer.awrite(
                "Connection: close{}{}".format(self.end_line, self.end_line)
            )
            await writer.awrite("{}{}".format(response, self.end_line))
            if rejected:
                await self.discard_input(reader)
            gc.collect()
            await uasyncio.sleep_ms(5)
        except OSError as e:
            print(e)
        finally:
            # reader and writer are the same Stream, whose socket is only
            # closed by wait_closed().
            writer.close()
            await writer.wait_closed()
            # gc_info()
