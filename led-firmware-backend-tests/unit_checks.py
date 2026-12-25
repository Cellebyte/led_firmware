"""Checks of the animations, the LED driver and the store.

Executed by test_backend.py inside of MicroPython.
"""
import asyncio
import os
import random
import sys
import time

import animations.hourglass
from animations.breath import Breath
from animations.hourglass import Hourglass
from animations.normal import Normal
from animations.off import Off
from animations.particles import Particles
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


def check_snake_shows_all_colours():
    selected = [(200, 0, 0), (0, 200, 0), (0, 0, 200)]
    for direction, sign in (("up", 1), ("down", -1)):
        leds, snake = setup(Snake, all_colours=True, colour_selectors=[1, 2, 3])
        snake.store.save("snake.direction", direction)
        snake.store.save("snake.steps", 7)
        for _ in range(LEDS // 7 * 2):
            snake.loop()
            body = [leds.pixels[(snake.position - sign * k) % LEDS] for k in range(30)]
            assert body == [colour for colour in selected for _ in range(10)], body
            assert len(lit(leds)) == 30
    # Less LEDs than colours
    snake.store.save("snake.length", 2)
    snake.loop()
    assert len(lit(leds)) == 2
    assert rejects(snake, all_colours=1.5)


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


def start_hourglass(**options):
    """Returns a function which draws the hourglass after this time in milliseconds."""
    clock = [1000]
    animations.hourglass.monotonic_ms = lambda: clock[0]
    leds, hourglass = setup(Hourglass, **options)
    hourglass.loop()

    def at(milliseconds):
        clock[0] = 1000 + milliseconds
        hourglass.loop()
        return lit(leds)

    return hourglass, at


def check_hourglass_is_exact():
    hourglass, at = start_hourglass(duration=100)
    half = LEDS // 2
    assert at(0) == set(range(half, LEDS)) and hourglass.remaining == 100
    # Three grains are falling, the waiting ones have not moved and left a gap.
    assert at(50000) == set(range(106)) | {124, 269, 324} | set(range(325, LEDS))
    assert hourglass.remaining == 50
    assert at(99900) == set(range(half - 1)) | {257} and hourglass.remaining == 1
    assert at(100000) == set() and hourglass.remaining == 0
    assert at(100500) == set(range(half))
    assert at(105000) == at(200000) == set(range(half))
    # The clock of the device starts over.
    assert at(-5000) == set(range(half)) and hourglass.remaining == 0


def check_hourglass_drains_from_the_middle():
    for direction in ("down", "up"):
        _, at = start_hourglass(duration=400, direction=direction)
        heights = [LEDS - 1 - i if direction == "up" else i for i in range(LEDS)]
        waiting = LEDS // 2
        for milliseconds in range(0, 400000, 1700):
            sand = {heights[i] for i in at(milliseconds)}
            assert len(sand) == LEDS // 2, milliseconds
            # At most one grain is on its way, everything else rests at one of the ends.
            top = LEDS
            while top - 1 in sand:
                top -= 1
            bottom = 0
            while bottom in sand:
                bottom += 1
            assert LEDS - top + bottom >= LEDS // 2 - 1, milliseconds
            assert top >= waiting, milliseconds
            waiting = top


def check_hourglass_starts_over():
    hourglass, at = start_hourglass(duration=100, direction="up")
    assert at(0) == set(range(LEDS // 2))
    at(30000)
    hourglass.update({"colour_selectors": [2, 3]})
    at(30000)
    assert hourglass.remaining == 70
    hourglass.update({"duration": 20})
    at(30000)
    at(35000)
    assert hourglass.remaining == 15
    hourglass.start()
    assert hourglass.remaining == 20


def check_particles_stay_within_their_limits():
    for effect in Particles.EFFECTS:
        for speed, density in ((1, 1), (50, 50), (100, 100)):
            options = {"speed": speed, "density": density, "colour_selectors": [2]}
            if effect != "fireworks":
                options["effect"] = effect
            leds, particles = setup(Particles, **options)
            bright = 0
            for _ in range(600):
                particles.loop()
                assert len(particles.particles) <= particles.MAX_PARTICLES
                for p in particles.particles:
                    assert isinstance(p.position, int) and isinstance(p.velocity, int)
                bright += bool(lit(leds))
            assert bright > 400, (effect, speed, density, bright)
            assert all(red == blue == 0 for red, _, blue in leds.pixels[:])


def check_explosions_mix_the_colours():
    selected = [(200, 0, 0), (0, 200, 0), (0, 0, 200)]
    for effect in ("fireworks", "dripdrop"):
        _, particles = setup(
            Particles, density=100, speed=100, colour_selectors=[1, 2, 3]
        )
        particles.store.save("particles.effect", effect)
        launched = []
        previous = []
        for _ in range(1500):
            particles.loop()
            new = [p for p in particles.particles if p not in previous]
            launched += [p.colour for p in new if p.bursts]
            colours = [p.colour for p in new if not p.bursts]
            if colours:
                assert set(colours) == set(selected), (effect, colours)
                assert all(colours.count(colours[0]) >= colours.count(c) for c in selected)
            previous = particles.particles
        assert launched[:4] == selected + selected[:1], (effect, launched)


def check_switching_the_effect_starts_over():
    leds, particles = setup(Particles, effect="pinball", density=100)
    for _ in range(300):
        particles.loop()
    particles.update({"effect": "dripdrop"})
    for _ in range(10):
        particles.loop()
    assert lit(leds) <= {LEDS - 1}, lit(leds)


def check_rejected_effect_options_keep_the_state():
    _, particles = setup(Particles)
    assert rejects(particles, speed=80, density=0)
    assert rejects(particles, speed=101)
    assert rejects(particles, speed=True)
    assert rejects(particles, density="50")
    assert rejects(particles, effect="unknown")
    assert rejects(particles, speed=80, direction="left")
    assert rejects(particles, change_colour=True)
    _, hourglass = setup(Hourglass)
    for duration in (0, -1, 86401, 1.5, None):
        assert rejects(hourglass, duration=duration), duration
    assert rejects(hourglass, remaining=5)


def writes_of(leds, loops):
    before = leds.pixels.writes
    for i in range(loops):
        asyncio.run(leds.loop(i))
    return leds.pixels.writes - before


def check_colours_survive_conversions():
    for red in range(0, 256, 51):
        for green in range(0, 256, 15):
            for blue in range(0, 256, 15):
                colour = RGB(red, green, blue)
                for other in (colour.as_hls(), colour.as_hsv()):
                    difference = other.as_rgb() - colour
                    assert all(abs(x) <= 1 for x in difference.as_tuple()), (colour, other)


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
    asyncio.run(leds.loop(0))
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
        (Particles, {"speed": 60}),
        (Particles, {"effect": "dripdrop", "density": 100}),
        (Particles, {"effect": "pinball"}),
    ):
        pictures = []
        for ticks in (1, 3):
            random.seed(1)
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
        asyncio.run(server.handle_request(stream, stream))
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
