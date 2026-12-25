"""Adds what MicroPython for WebAssembly lacks. Has to be imported before the backend."""
import asyncio
import sys
import time

import micropython


class MicroPython:
    """The builtin module cannot be extended, so it is replaced."""

    @staticmethod
    def alloc_emergency_exception_buf(size):
        pass


for name in dir(micropython):
    if not name.startswith("__"):
        setattr(MicroPython, name, getattr(micropython, name))
sys.modules["micropython"] = MicroPython


class Stream:
    """Reader and writer of a connection."""

    def __init__(self, data: bytes):
        self.data = data
        self.sent = []

    def get_extra_info(self, name):
        return ("127.0.0.1", 0)

    async def read(self, size):
        chunk = self.data[:size]
        self.data = self.data[size:]
        return chunk

    async def awrite(self, data):
        self.sent.append(data)

    def close(self):
        pass

    async def wait_closed(self):
        pass


handle_client = None


async def start_server(callback, host, port, backlog):
    global handle_client
    handle_client = callback


def request(data: str, respond):
    """Calls respond with the response, which is empty if the connection was lost."""

    async def handle():
        while handle_client is None:
            await asyncio.sleep_ms(1)
        stream = Stream(data.encode())
        try:
            await handle_client(stream, stream)
        except Exception as e:
            sys.print_exception(e)
        respond("".join(stream.sent))

    asyncio.create_task(handle())


# JavaScript owns the event loop. So this returns at once and the tasks continue afterwards.
asyncio.run = asyncio.create_task
asyncio.Loop.stop = lambda: None
asyncio.start_server = start_server
# It waits until the clock advances, which never happens with the fake timers of the tests.
time.sleep_us = lambda duration: None
