"""Checks of the animations, the LED driver and the store.

Executed by test_backend.py inside of MicroPython.
"""
import os
import sys
import time

import uasyncio
from animations.breath import Breath
from animations.normal import Normal
from animations.off import Off
from animations.rainbow import Rainbow
from animations.snake import Snake
from driver.colour_palettes import ColourPalettes
from driver.led import LEDDriver
from driver.store import Store
from objects.animation import Animation
from objects.rgb import RGB
from webserver.http import HTTPServer

LEDS = 432
OFF = (0, 0, 0)


def setup(cls, **options):
    store = Store()
    store.state = {}
    leds = LEDDriver(LEDS, 1, store=store)
    palettes = ColourPalettes(store, 7, 4)
    palettes[1][1] = RGB(200, 0, 0)
    palettes[1][2] = RGB(0, 200, 0)
    palettes[1][3] = RGB(0, 0, 200)
    if cls in (Off, Rainbow):
        animation = cls(store, leds)
    else:
        animation = cls(store, leds, palettes)
    leds.register_animation(animation)
    leds.animation = Animation(animation.ANIMATION.value)
    if options:
        animation.update(options)
    return leds, animation


def lit(leds):
    return {i for i in range(LEDS) if leds.pixels[i] != OFF}


def rejects(animation, **options):
    before = dict(animation.store.state)
    try:
        animation.update(options)
    except (ValueError, AssertionError):
        return animation.store.state == before
    return False


def check_snake_shape():
    for length, steps in ((30, 2), (30, 7), (431, 7), (1, 1), (5, 100), (30, 431)):
        for direction in ("up", "down"):
            leds, snake = setup(Snake, change_colour=True)
            snake.store.save("snake.length", length)
            snake.store.save("snake.steps", steps)
            snake.store.save("snake.direction", direction)
            for _ in range(900):
                snake.loop()
            sign = 1 if direction == "up" else -1
            for _ in range(50):
                previous = snake.position
                snake.loop()
                expected = {(snake.position - sign * k) % LEDS for k in range(length)}
                assert lit(leds) == expected, (length, steps, direction)
                assert snake.position != previous


def check_snake_colour_order():
    leds, snake = setup(Snake, change_colour=True, colour_selectors=[1, 2, 3])
    colours = []
    for _ in range(LEDS * 4):
        snake.loop()
        colour = leds.pixels[snake.position]
        if not colours or colours[-1] != colour:
            colours.append(colour)
    assert colours == [(200, 0, 0), (0, 200, 0), (0, 0, 200), (200, 0, 0)], colours


def check_breath_reaches_both_ends():
    for dim in (0.05, 1):
        leds, breath = setup(Breath, dim_percentage=dim)
        seen = set()
        for _ in range(100):
            breath.loop()
            seen.add(leds.pixels[0])
        assert OFF in seen and (200, 0, 0) in seen, (dim, seen)


def check_breath_shorter_colour_list():
    leds, breath = setup(
        Breath, dim_percentage=0.5, change_colour=True, colour_selectors=[1, 2, 3]
    )
    for _ in range(20):
        breath.loop()
        breath.update({"colour_selectors": [1]})
        breath.loop()
        breath.update({"colour_selectors": [1, 2, 3]})


def check_rejected_updates_keep_the_state():
    _, snake = setup(Snake)
    assert rejects(snake, length=50, steps=0)
    assert rejects(snake, length=LEDS)
    assert rejects(snake, steps=LEDS)
    assert rejects(snake, colour_selectors=[])
    assert rejects(snake, palette_selector=2, colour_selectors=[99])
    _, breath = setup(Breath)
    for value in (0, -1, 1.1, "1", None, True):
        assert rejects(breath, dim_percentage=value), value
    _, rainbow = setup(Rainbow)
    assert rejects(rainbow, period=0)


def writes_of(leds, loops):
    before = leds.pixels.writes
    for i in range(loops):
        uasyncio.run(leds.loop(i))
    return leds.pixels.writes - before


def check_only_changes_are_written():
    for cls in (Normal, Off):
        leds, _ = setup(cls)
        leds.REFRESH_MS = 60000
        assert writes_of(leds, 1) == 1
        assert writes_of(leds, 20) == 0
        leds.set(RGB(1, 2, 3), 5)
        assert writes_of(leds, 20) == 1, cls
        assert leds.pixels[5] == leds.pixels[0]
    leds, _ = setup(Snake)
    assert writes_of(leds, 20) == 20


def check_unchanged_leds_are_refreshed():
    leds, _ = setup(Normal)
    leds.REFRESH_MS = 30
    writes_of(leds, 1)
    time.sleep_ms(40)
    assert writes_of(leds, 2) == 1


def check_failing_animation_keeps_the_task_alive():
    leds, rainbow = setup(Rainbow)
    rainbow.store.save("rainbow.period", 0)
    uasyncio.run(leds.loop(0))
    rainbow.store.save("rainbow.period", 5)
    assert writes_of(leds, 1) == 1


def check_ticks_follow_the_clock():
    leds, _ = setup(Normal)
    previous = 0
    total = 0
    for now in (5, 20, 45, 59, 60, 160):
        previous = leds.update_ticks(now, previous)
        total += leds.ticks
    assert total == 160 // leds.FRAME_MS, total
    assert leds.update_ticks(10000, previous) == 10000
    assert leds.ticks == leds.MAX_TICKS


def check_speed_does_not_depend_on_the_frame_rate():
    for cls, options in (
        (Snake, {"steps": 3}),
        (Breath, {"dim_percentage": 0.02}),
    ):
        pictures = []
        for ticks in (1, 3):
            leds, animation = setup(cls, **options)
            leds.ticks = ticks
            for _ in range(30 // ticks):
                animation.loop()
            pictures.append(bytes(leds.pixels.buf))
        assert pictures[0] == pictures[1] and any(pictures[0]), cls


class FakeStream:
    """Peername has the format of the ESP32, which differs from the Unix version."""

    def __init__(self, address):
        self.address = address
        self.request = b"GET / HTTP/1.1\r\n\r\n"
        self.output = ""

    def get_extra_info(self, name):
        return {"peername": (self.address, 50000)}[name]

    async def read(self, n):
        request, self.request = self.request, b""
        return request

    async def awrite(self, data):
        self.output += data

    def close(self):
        pass

    async def wait_closed(self):
        pass


class FakeHandler:
    def handle(self, request):
        from apiserver.response import Response

        return Response({}, 200)


def check_allowed_clients():
    for allowed, address, status in (
        ((), "10.0.0.2", "200"),
        (("10.0.0.1", "10.0.0.2"), "10.0.0.2", "200"),
        (("10.0.0.1",), "10.0.0.2", "403"),
        ("10.0.0.12", "10.0.0.1", "403"),
        ("10.0.0.12", "10.0.0.12", "200"),
    ):
        server = HTTPServer("", "", 80, FakeHandler(), allowed_clients=allowed)
        stream = FakeStream(address)
        uasyncio.run(server.handle_request(stream, stream))
        assert stream.output.split(" ")[1] == status, (allowed, address, stream.output)


def write_file(name, content):
    with open(name, "w") as file:
        file.write(content)


def check_store_ignores_corrupt_files():
    for content in ('{"a": ', "", "\0" * 20):
        write_file(Store.state_file, content)
        assert Store().state == {}


def check_store_writes_only_changes():
    store = Store()
    calls = []
    original = store.store_state
    store.store_state = lambda: (calls.append(1), original())
    store.save("a", 1)
    store.store_changes()
    store.save("a", 1)
    store.delete("missing")
    store.store_changes()
    assert len(calls) == 1, calls
    assert Store().state == {"a": 1}
    store.delete("a")
    store.store_changes()
    assert len(calls) == 2 and Store().state == {}


def check_store_retries_and_keeps_the_old_file():
    store = Store()
    store.save("a", 1)
    store.store_changes()
    store.save("a", 2)
    store.temp_file = "missing/state.json.tmp"
    store.store_changes()
    assert Store().state == {"a": 1}
    del store.temp_file
    store.store_changes()
    assert Store().state == {"a": 2}


failures = 0
for name, check in sorted(globals().items()):
    if name.startswith("check_"):
        try:
            os.remove(Store.state_file)
        except OSError:
            pass
        try:
            check()
            print("CHECK", name, "ok")
        except Exception as e:
            failures += 1
            print("CHECK", name, "FAILED")
            sys.print_exception(e)
sys.exit(1 if failures else 0)
