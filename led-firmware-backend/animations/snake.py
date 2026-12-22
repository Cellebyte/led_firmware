from collections import OrderedDict

import driver.colour_palettes
import driver.led
import driver.store
from errors import VALUE_NOT_IN_RANGE
from objects.animation import Animation
from objects.direction import Direction
from objects.rgb import COLOURS

import animations.normal


class Snake(animations.normal.Normal):
    ANIMATION: Animation = Animation("snake")
    colour_selectors_max_len = 16
    _direction = Direction("up")

    def __init__(
        self,
        store: driver.store.Store,
        leds: driver.led.LEDDriver,
        colour_palettes: driver.colour_palettes.ColourPalettes,
    ):
        super().__init__(store, leds, colour_palettes)
        self.position = 0
        self.end_position = self.leds.len_leds

    def validate_led_count(self, value: int, hint: str):
        if not 1 <= value < self.leds.len_leds:
            raise ValueError(
                VALUE_NOT_IN_RANGE(
                    self.__class__.__name__, hint, value, 1, self.leds.len_leds - 1
                )
            )

    @property
    def steps(self) -> int:
        data = self.store.load(self.get_key("steps"), default=1)
        assert isinstance(data, int)
        return data

    @steps.setter
    def steps(self, value: int):
        assert isinstance(value, int)
        self.validate_led_count(value, "steps")
        self.store.save(self.get_key("steps"), value)

    @property
    def length(self) -> int:
        data = self.store.load(self.get_key("length"), default=30)
        assert isinstance(data, int)
        return data

    @length.setter
    def length(self, value: int):
        assert isinstance(value, int)
        self.validate_led_count(value, "length")
        self.store.save(self.get_key("length"), value)

    @property
    def direction(self) -> Direction:
        data = Direction(
            self.store.load(self.get_key("direction"), default=Direction("up").value)
        )
        return data

    @direction.setter
    def direction(self, value: Direction):
        assert isinstance(value, Direction)
        self.store.save(self.get_key("direction"), value.value)

    def apply(self, data: dict) -> bool:
        changed = False
        if "length" in data.keys() and int(data["length"]) != self.length:
            self.length = int(data["length"])
            changed = True
        if "steps" in data.keys() and int(data["steps"]) != self.steps:
            self.steps = int(data["steps"])
            changed = True
        if "direction" in data.keys() and data["direction"] != self.direction.value:
            self.direction = Direction(data["direction"])
            changed = True
        return super().apply(data) or changed

    def as_dict(self) -> dict:
        return OrderedDict(
            [
                ("length", self.length),
                ("steps", self.steps),
                ("direction", self.direction.value),
            ]
            + [(key, value) for key, value in super().as_dict().items()]
        )

    def loop(self):
        if self.direction.value == "up":
            if self.change_colour and self.position == 0:
                self._colour_selector_index = self._colour_selector_index + 1
            if not self._colour_selector_index < len(self.colour_selectors):
                self._colour_selector_index = 0
                return
            if self.position <= self.length:
                self.leds.set(self.colour.normalize(), self.position)
            elif self.position > self.length and self.position < self.leds.len_leds:
                self.end_position = 0
                self.leds.set(COLOURS.BLACK, self.position - self.length)
                self.leds.set(self.colour.normalize(), self.position)
            elif self.position >= self.leds.len_leds:
                self.end_position = self.position - self.length
                self.position = -1
            if self.end_position < self.leds.len_leds:
                self.leds.set(COLOURS.BLACK, self.end_position)
                self.end_position += self.steps
            self.position += self.steps
        elif self.direction.value == "down":
            raise NotImplementedError(
                "This direction {} is not implemented for Snake".format(self.direction)
            )
