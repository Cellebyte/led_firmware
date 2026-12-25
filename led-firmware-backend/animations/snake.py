from collections import OrderedDict

import driver.colour_palettes
import driver.led
import driver.store
from errors import VALUE_NOT_IN_RANGE, VALUE_NOT_OF_TYPE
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
        self.position = -1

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

    @property
    def all_colours(self) -> bool:
        """Whether the snake shows all colours at once instead of one of them."""
        return self.store.load(self.get_key("all_colours"), default=False)

    @all_colours.setter
    def all_colours(self, value: bool):
        if not isinstance(value, bool):
            raise ValueError(
                VALUE_NOT_OF_TYPE(self.__class__.__name__, "all_colours", value, bool)
            )
        self.store.save(self.get_key("all_colours"), value)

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
        if "all_colours" in data and data["all_colours"] != self.all_colours:
            self.all_colours = data["all_colours"]
            changed = True
        return super().apply(data) or changed

    def as_dict(self) -> dict:
        return OrderedDict(
            [
                ("length", self.length),
                ("steps", self.steps),
                ("direction", self.direction.value),
                ("all_colours", self.all_colours),
            ]
            + [(key, value) for key, value in super().as_dict().items()]
        )

    def draw_all_colours(self, step: int, length: int):
        """Splits the snake into parts of the same length, the first colour is its head."""
        self.leds.pixels.clear()
        colours = len(self.colour_selectors)
        for index in range(colours):
            start = index * length // colours
            end = (index + 1) * length // colours
            first = self.position - end + 1 if step > 0 else self.position + start
            self.leds.set_range(first, end - start, self.get_selected(index))

    def loop(self):
        leds = self.leds.len_leds
        step = 1 if self.direction.value == "up" else -1
        length = self.length
        if self.all_colours:
            self.position += step * self.steps * self.leds.ticks
            self.position %= leds
            self.draw_all_colours(step, length)
            return
        colour = self.colour.normalize()
        for _ in range(min(self.steps * self.leds.ticks, leds)):
            position = self.position + step
            if not 0 <= position < leds:
                position %= leds
                if self.change_colour:
                    self._colour_selector_index = (
                        self._colour_selector_index + 1
                    ) % len(self.colour_selectors)
                    colour = self.colour.normalize()
            self.position = position
            self.leds.set(COLOURS.BLACK, (position - step * length) % leds)
            self.leds.set(colour, position)
