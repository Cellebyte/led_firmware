import asyncio
import time

import animations.base
from machine import Pin
from driver.custom_neopixel import CustomNeoPixel as NeoPixel
from objects.animation import Animation
from objects.rgb import COLOURS, RGB

from driver.store import Store


class LEDDriver:

    LED_PIN = 19
    MAX_HUE = RGB.MAX
    FRAME_MS = 20
    # Animations continue from here instead of jumping after a longer pause.
    MAX_TICKS = 5
    # Unchanged LEDs are refreshed, as the strip may lose power on its own.
    REFRESH_MS = 1000

    class ChannelMode:
        RGB = 0
        GRB = 1

    def __init__(self, leds, meters, store, debug=False, channel_mode=ChannelMode.RGB) -> None:
        self.pin = Pin(self.LED_PIN, Pin.OUT)
        self.pixels = NeoPixel(
            self.pin, round(leds * meters), timing=(300, 1090, 1090, 320)
        )
        self.store: Store = store
        self.debug = debug
        self.channel_mode = channel_mode
        self.animations = {}
        self.last_write = time.ticks_ms()
        self.watchdog = None
        # Number of frames an animation has to advance in its loop().
        self.ticks = 1

    @property
    def len_leds(self) -> int:
        return len(self.pixels)

    @property
    def animation(self) -> Animation:
        data = self.store.load(
            self.__class__.__name__,
            default=Animation(animation="normal").as_dict(),
        )
        assert isinstance(data, dict)
        return Animation.from_dict(data)

    def register_animation(self, animation: animations.base.BaseAnimation):
        assert isinstance(animation, animations.base.BaseAnimation)
        self.animations[animation.ANIMATION] = animation

    @animation.setter
    def animation(self, value: Animation):
        assert isinstance(value, Animation)
        self.store.save(self.__class__.__name__, value.as_dict())

    def write(self):
        self.pixels.write()
        # Needed due to datasheet of WS2815
        self.pin.off()
        time.sleep_us(300)
        self.last_write = time.ticks_ms()

    def write_changes(self):
        age = time.ticks_diff(time.ticks_ms(), self.last_write)
        if self.pixels.changed or age >= self.REFRESH_MS:
            self.write()

    async def start(self):
        count = 0
        previous = time.ticks_ms()
        while True:
            if self.watchdog is not None:
                self.watchdog.feed()
            count += 1
            if count >= 60:
                count = 0
            previous = self.update_ticks(time.ticks_ms(), previous)
            await self.loop(count)
            elapsed = time.ticks_diff(time.ticks_ms(), previous)
            await asyncio.sleep_ms(max(5, self.FRAME_MS - elapsed))

    def update_ticks(self, now: int, previous: int) -> int:
        """Sets the frames due since previous, returns the time they are due until."""
        ticks = time.ticks_diff(now, previous) // self.FRAME_MS
        if ticks > self.MAX_TICKS:
            self.ticks = self.MAX_TICKS
            return now
        self.ticks = ticks
        return time.ticks_add(previous, ticks * self.FRAME_MS)

    def remap_color_channel(self, pixel: tuple[int, int, int]) -> tuple[int, int, int]:
        if self.channel_mode == self.ChannelMode.GRB:
            ## this swaps the color channel of red and green
            return (pixel[1],pixel[0],pixel[2])
        return pixel

    def set(self, rgb: RGB, unit):
        self.pixels[unit] = self.remap_color_channel(rgb.as_normalized_tuple())

    def get(self, unit) -> RGB:
        return RGB.from_tuple(self.remap_color_channel(self.pixels[unit]))

    def set_range(self, first: int, amount: int, rgb: RGB):
        """Sets neighbouring LEDs, it continues at the start of the strip after the end."""
        while amount > 0:
            first %= self.len_leds
            fitting = min(amount, self.len_leds - first)
            self.set(rgb, first)
            buf = self.pixels.buf
            buf[first * 3 : (first + fitting) * 3] = (
                bytes(buf[first * 3 : first * 3 + 3]) * fitting
            )
            first += fitting
            amount -= fitting

    def set_all(self, rgb: RGB):
        self.pixels.fill(self.remap_color_channel(rgb.as_normalized_tuple()))

    def reset(self):
        self.set_all(COLOURS.BLACK)
        self.write()

    async def loop(self, count):
        try:
            self.animations[self.animation].loop()
            self.write_changes()
        except KeyError:
            if count % 30 == 0:
                print(
                    f"{self.animation.__class__.__name__}('{self.animation.value}') is not implemented"
                    )
        except Exception as e:
            # Keep the task alive, so another animation can still be selected.
            if count % 30 == 0:
                print(f"Animation failed: {repr(e)}")
