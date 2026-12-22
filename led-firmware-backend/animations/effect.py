"""Base of the animations which consist of glowing points.

Only integers are used, as MicroPython allocates memory for every float.
"""
from collections import OrderedDict

import driver.colour_palettes
import driver.led
import driver.store
from errors import VALUE_NOT_IN_RANGE
from objects.direction import Direction

import animations.normal

# Positions are heights above the ground in fractions of a LED.
UNIT = 4096


class Effect(animations.normal.Normal):
    colour_selectors_max_len = 16
    default_direction = "up"

    def __init__(
        self,
        store: driver.store.Store,
        leds: driver.led.LEDDriver,
        colour_palettes: driver.colour_palettes.ColourPalettes,
    ):
        super().__init__(store, leds, colour_palettes)
        self.top = leds.len_leds - 1
        self.mirrored = False
        self.red, self.green, self.blue = self.find_channels()

    def find_channels(self) -> list[int]:
        """Returns where the buffer of the LEDs contains red, green and blue."""
        pixels = self.leds.pixels
        previous = pixels[0]
        pixels[0] = self.leds.remap_color_channel((1, 2, 3))
        channels = list(pixels.buf[:3])
        pixels[0] = previous
        return [channels.index(value) for value in (1, 2, 3)]

    @property
    def direction(self) -> str:
        return self.store.load(self.get_key("direction"), default=self.default_direction)

    def get_colour(self, index: int) -> tuple[int, int, int]:
        colour = self.colour_palettes[self.palette_selector][
            self.colour_selectors[index]
        ]
        if colour is None:
            return (0, 0, 0)
        return colour.as_normalized_tuple()

    def light(self, height: int, colour: tuple[int, int, int], level: int):
        """Adds light to one LED, the level 256 is the full brightness."""
        if not 0 <= height <= self.top:
            return
        buf = self.leds.pixels.buf
        index = (self.top - height if self.mirrored else height) * 3
        i = index + self.red
        value = buf[i] + (colour[0] * level >> 8)
        buf[i] = value if value < 255 else 255
        i = index + self.green
        value = buf[i] + (colour[1] * level >> 8)
        buf[i] = value if value < 255 else 255
        i = index + self.blue
        value = buf[i] + (colour[2] * level >> 8)
        buf[i] = value if value < 255 else 255

    def light_between(self, position: int, colour: tuple[int, int, int], level: int):
        """Shares the light between two LEDs, which makes slow movements smooth."""
        height = position // UNIT
        upper = (position % UNIT) >> 4
        self.light(height, colour, level * (256 - upper) >> 8)
        self.light(height + 1, colour, level * upper >> 8)

    def fill(self, height: int, amount: int, colour: tuple[int, int, int]):
        """Sets neighbouring LEDs, which is a lot faster than one by one."""
        if amount <= 0:
            return
        pixel = bytearray(3)
        pixel[self.red], pixel[self.green], pixel[self.blue] = colour
        first = self.top - height - amount + 1 if self.mirrored else height
        self.leds.pixels.buf[first * 3 : (first + amount) * 3] = (
            bytes(pixel) * amount
        )

    def apply_number(self, data: dict, name: str, minimum: int, maximum: int) -> bool:
        if name not in data or data[name] == getattr(self, name):
            return False
        value = data[name]
        if (
            isinstance(value, bool)
            or not isinstance(value, int)
            or not minimum <= value <= maximum
        ):
            raise ValueError(
                VALUE_NOT_IN_RANGE(
                    self.__class__.__name__, name, value, minimum, maximum
                )
            )
        self.store.save(self.get_key(name), value)
        return True

    def apply(self, data: dict) -> bool:
        changed = super().apply(
            {
                key: data[key]
                for key in ("colour_selectors", "palette_selector")
                if key in data
            }
        )
        if "direction" in data and data["direction"] != self.direction:
            self.store.save(
                self.get_key("direction"), Direction(data["direction"]).value
            )
            changed = True
        return changed

    def as_dict(self):
        return OrderedDict(
            [
                ("colour_selectors", self.colour_selectors),
                ("palette_selector", self.palette_selector),
                ("direction", self.direction),
            ]
        )
