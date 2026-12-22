"""Runs the backend with the Unix version of MicroPython and stubs for the hardware."""
import json
import os
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
from pathlib import Path

TESTS = Path(__file__).resolve().parent
BACKEND = TESTS.parent / "led-firmware-backend"
MICROPYTHON = shutil.which(os.environ.get("MICROPYTHON", "micropython"))

ROMFS = TESTS.parent / "build" / "led_firmware.romfs"

ANIMATION = "/api/v1/animation/"
PALETTES = "/api/v1/palettes/"
COLOURS = PALETTES + "1/colours/"
LEDS = "/api/v1/leds/"
GREEN = {"red": 0, "green": 255, "blue": 0}

# Parts of app.py which do not exist in or are not possible with the Unix version.
APP_REPLACEMENTS = {
    "micropython.alloc_emergency_exception_buf(100)": "pass",
}


def setUpModule():
    if MICROPYTHON is None:
        raise RuntimeError("micropython not found, set MICROPYTHON to its path")


def micropython(script, directory, **kwargs):
    path = ":".join([str(TESTS / "stubs"), str(BACKEND), ".frozen"])
    return subprocess.Popen(
        [MICROPYTHON, str(script)], cwd=directory, env={"MICROPYPATH": path}, **kwargs
    )


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


class Backend:
    def __init__(self, directory, state=None, wlan=True, secure=""):
        self.directory = Path(directory)
        self.port = free_port()
        if state is not None:
            (self.directory / "state.json").write_text(state)
        self.set_wlan(wlan)
        (self.directory / "secure.py").write_text(
            'wlan = "ssid"\npassword = "password"\n' + secure
        )
        source = (BACKEND / "app.py").read_text()
        replacements = dict(APP_REPLACEMENTS)
        replacements["        80,\n"] = f"        {self.port},\n"
        for old, new in replacements.items():
            assert source.count(old) == 1, old
            source = source.replace(old, new)
        (self.directory / "app.py").write_text(source)
        shutil.copy(BACKEND / "main.py", self.directory)
        self.log_file = open(self.directory / "log", "w")
        self.process = micropython(
            "main.py", directory, stdout=self.log_file, stderr=self.log_file
        )
        for _ in range(100):
            try:
                self.connect().close()
                return
            except OSError:
                time.sleep(0.05)
        self.stop()
        raise RuntimeError("backend did not start:\n" + self.log())

    def set_wlan(self, up):
        path = self.directory / "wlan_up"
        path.touch() if up else path.unlink(missing_ok=True)

    def stop(self):
        self.process.terminate()
        self.process.wait()
        self.log_file.close()

    def log(self):
        return (self.directory / "log").read_text()

    def connect(self):
        return socket.create_connection(("127.0.0.1", self.port), 2)

    def send(self, *parts, timeout=8):
        """Sends each part in its own packet, returns status, headers and body."""
        with self.connect() as sock:
            sock.settimeout(timeout)
            for part in parts:
                sock.sendall(part)
                time.sleep(0.05)
            data = b""
            while chunk := sock.recv(4096):
                data += chunk
        head, body = data.split(b"\r\n\r\n", 1)
        status, *headers = head.decode().split("\r\n")
        headers = dict(header.split(": ", 1) for header in headers)
        return int(status.split()[1]), headers, json.loads(body)

    def request(self, method, path, body=None):
        if not isinstance(body, str):
            body = "" if body is None else json.dumps(body)
        return self.send(
            f"{method} {path} HTTP/1.1\r\nContent-Length: {len(body)}\r\n\r\n{body}".encode()
        )

    def leds_move(self, timeout=8):
        seen = set()
        end = time.monotonic() + timeout
        while time.monotonic() < end and len(seen) < 2:
            seen.add(str(self.request("GET", LEDS + "40")[2]))
            time.sleep(0.05)
        return len(seen) > 1


class UnitChecks(unittest.TestCase):
    def test_unit_checks(self):
        with tempfile.TemporaryDirectory() as directory:
            process = micropython(
                TESTS / "unit_checks.py",
                directory,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
            )
            output, _ = process.communicate(timeout=120)
        self.assertEqual(process.returncode, 0, output)
        self.assertIn("CHECK", output)


@unittest.skipUnless(ROMFS.exists(), "needs `make build`")
class RomfsTest(unittest.TestCase):
    SCRIPT = """
import sys, vfs
with open(sys.argv[1], "rb") as file:
    vfs.mount(vfs.VfsRom(memoryview(file.read())), "/image")
sys.path[:] = [sys.argv[2], ".frozen", "/image"]
sys.modules["secure"] = object()
import app
from animations import breath, hourglass, particles, rainbow, snake
from apiserver.handlers import colour_palettes_handler
print(app.__file__, particles.__file__)
"""

    def test_program_is_loaded_from_the_romfs(self):
        with tempfile.TemporaryDirectory() as directory:
            script = Path(directory) / "romfs.py"
            script.write_text(self.SCRIPT)
            result = subprocess.run(
                [MICROPYTHON, str(script), str(ROMFS), str(TESTS / "stubs")],
                cwd=directory,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                timeout=60,
            )
        self.assertEqual(
            result.stdout.split(), ["/image/app.mpy", "/image/animations/particles.mpy"]
        )


class BackendTest(unittest.TestCase):
    def start(self, **kwargs):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        backend = Backend(directory.name, **kwargs)
        self.addCleanup(backend.stop)
        return backend


class ApiTest(BackendTest):
    def setUp(self):
        self.backend = self.start()

    def assert_status(self, cases):
        for method, path, body, expected in cases:
            with self.subTest(method=method, path=path, body=body):
                status, headers, _ = self.backend.request(method, path, body)
                self.assertEqual(status, expected)
                self.assertEqual(headers["Content-Type"], "application/json")

    def test_animations(self):
        self.assert_status(
            [
                ("GET", ANIMATION, None, 200),
                ("PUT", ANIMATION, {"animation": "snake"}, 201),
                ("PUT", ANIMATION, "{", 400),
                ("PUT", ANIMATION, {}, 400),
                ("PUT", ANIMATION, [], 400),
                ("PUT", ANIMATION, {"animation": "unknown"}, 400),
                ("PUT", ANIMATION + "snake", {"direction": "down"}, 200),
                ("PUT", ANIMATION + "snake", {"direction": "down"}, 400),
                ("PUT", ANIMATION + "snake", {"direction": "left"}, 400),
                ("PUT", ANIMATION + "snake", {"length": None}, 400),
                ("PUT", ANIMATION + "normal", [], 400),
                ("PUT", ANIMATION + "normal", {"palette_selector": 9}, 400),
                ("PUT", ANIMATION + "rainbow", {"period": 5}, 400),
                ("PUT", ANIMATION + "rainbow", {"period": 6}, 200),
                ("PUT", ANIMATION + "breath", {"dim_percentage": 0.02}, 200),
                ("PUT", ANIMATION + "hourglass", {"duration": 60}, 200),
                ("PUT", ANIMATION + "hourglass", {"duration": 0}, 400),
                ("PUT", ANIMATION + "hourglass", {"remaining": 5}, 400),
                ("PUT", ANIMATION + "particles", {"effect": "pinball"}, 200),
                ("PUT", ANIMATION + "particles", {"effect": "unknown"}, 400),
                ("PUT", ANIMATION + "off", {"a": 1}, 400),
                ("GET", "/unknown", None, 501),
            ]
        )
        self.assertNotIn("Traceback", self.backend.log())

    def test_hourglass(self):
        hourglass = ANIMATION + "hourglass"
        self.backend.request("PUT", hourglass, {"duration": 60})
        self.backend.request("PUT", ANIMATION, {"animation": "hourglass"})
        time.sleep(2.5)
        self.assertIn(self.backend.request("GET", hourglass)[2]["remaining"], (57, 58))
        self.backend.request("PUT", ANIMATION, {"animation": "hourglass"})
        self.assertEqual(self.backend.request("GET", hourglass)[2]["remaining"], 60)

    def test_particles(self):
        self.backend.request("PUT", ANIMATION, {"animation": "particles"})
        for effect in ("sparkler", "dripdrop", "pinball", "fireworks"):
            self.backend.request("PUT", ANIMATION + "particles", {"effect": effect})
            time.sleep(0.5)
        self.assertNotIn("Animation failed", self.backend.log())

    def test_colours(self):
        self.assert_status(
            [
                ("GET", PALETTES + "9", None, 404),
                ("GET", COLOURS + "3", None, 404),
                ("DELETE", COLOURS + "3", None, 404),
                ("POST", COLOURS + "3", GREEN, 201),
                ("GET", COLOURS + "3", None, 200),
                ("DELETE", COLOURS + "3", None, 200),
                ("GET", COLOURS + "99", None, 400),
                ("POST", COLOURS, {}, 400),
                ("POST", COLOURS, "", 400),
            ]
        )
        self.assertEqual(self.backend.request("POST", COLOURS, GREEN)[2], {"2": GREEN})
        status, _, body = self.backend.request("DELETE", COLOURS)
        self.assertEqual((status, body["2"]), (200, GREEN))
        self.assertEqual(self.backend.request("GET", COLOURS)[2], {})

    def test_leds(self):
        self.assertEqual(self.backend.request("POST", LEDS + "7", GREEN)[0], 201)
        self.assertEqual(self.backend.request("GET", LEDS + "7")[2], GREEN)
        self.assertEqual(self.backend.request("GET", ANIMATION)[2]["animation"], "manual")
        self.assertEqual(self.backend.request("GET", LEDS + "999")[0], 404)


class HttpTest(BackendTest):
    post = b"POST " + LEDS.encode() + b" HTTP/1.1\r\n"
    body = json.dumps(GREEN).encode()

    def length(self, length):
        return b"Content-Length: %d\r\n\r\n" % length

    def test_requests(self):
        backend = self.start()
        long_header = b"X: " + b"a" * 600 + b"\r\n"
        complete = self.post + long_header + self.length(len(self.body)) + self.body
        cases = {
            "browser sized headers": ([complete], 201),
            "split headers": ([complete[:60], complete[60:]], 201),
            "body in second packet": (
                [self.post + self.length(len(self.body)), self.body],
                201,
            ),
            "largest body": ([self.post + self.length(512) + self.body.ljust(512)], 201),
            "large body": ([self.post + self.length(5000), b" " * 5000], 413),
            "large headers": ([self.post + b"X: " + b"a" * 7000 + b"\r\n\r\n"], 431),
            "invalid length": ([self.post + b"Content-Length: a\r\n\r\n"], 400),
            "negative length": ([self.post + self.length(-1)], 400),
            "invalid utf8": ([self.post + self.length(2) + b"\xff\xfe"], 400),
            "HTTP/1.0": ([b"GET / HTTP/1.0\r\n\r\n"], 505),
            "idle": ([], 408),
        }
        for name, (parts, expected) in cases.items():
            with self.subTest(name):
                self.assertEqual(backend.send(*parts)[0], expected)

    def test_headers_are_not_logged(self):
        backend = self.start()
        backend.send(b"GET " + ANIMATION.encode() + b" HTTP/1.1\r\nCookie: secret\r\n\r\n")
        self.assertIn("GET " + ANIMATION, backend.log())
        self.assertNotIn("secret", backend.log())


class RobustnessTest(BackendTest):
    def test_starts_without_wlan(self):
        backend = self.start(
            wlan=False, state=json.dumps({"LEDDriver": {"animation": "snake"}})
        )
        self.assertTrue(backend.leds_move())
        self.assertIn("connecting to network", backend.log())
        self.assertNotIn("network config", backend.log())
        self.assertNotIn("Traceback", backend.log())
        backend.set_wlan(True)
        time.sleep(11)
        self.assertEqual(backend.log().count("network config"), 1)
        backend.set_wlan(False)
        time.sleep(1.5)
        backend.set_wlan(True)
        time.sleep(11)
        self.assertEqual(backend.log().count("network config"), 2)

    def test_watchdog_is_optional(self):
        backend = self.start()
        time.sleep(0.5)
        self.assertFalse((backend.directory / "wdt_timeout").exists())
        backend = self.start(secure="watchdog = True\n")
        self.assertEqual((backend.directory / "wdt_timeout").read_text(), "8000")
        feeds = backend.directory / "wdt_feeds"
        before = feeds.stat().st_size
        time.sleep(1)
        self.assertGreater(feeds.stat().st_size - before, 10)

    def test_other_clients_are_rejected(self):
        backend = self.start(secure='allowed_clients = ("192.0.2.1",)\n')
        self.assertEqual(backend.request("GET", ANIMATION)[0], 403)
        self.assertEqual(backend.request("POST", LEDS, GREEN)[0], 403)

    def test_recovers_from_invalid_saved_options(self):
        state = {"LEDDriver": {"animation": "rainbow"}, "rainbow.period": 0}
        backend = self.start(state=json.dumps(state))
        time.sleep(0.5)
        self.assertEqual(
            backend.request("PUT", ANIMATION + "rainbow", {"period": 5})[0], 200
        )
        self.assertTrue(backend.leds_move())

    def test_state_survives_a_restart(self):
        backend = self.start(state='{"half": ')
        backend.request("PUT", ANIMATION + "snake", {"length": 77})
        time.sleep(6)
        state = (backend.directory / "state.json").read_text()
        restarted = self.start(state=state)
        self.assertEqual(
            restarted.request("GET", ANIMATION + "snake")[2]["length"], 77
        )


if __name__ == "__main__":
    unittest.main()
