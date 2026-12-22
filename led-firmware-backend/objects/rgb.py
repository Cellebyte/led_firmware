import colorsys
from typing import Union

from errors import VALUE_NOT_IN_RANGE

import objects.hls
import objects.hsv
import objects.vector


class RGB(objects.vector.Vector):
    MIN = 0
    MAX = 255

    MAPPING = {"x": "red", "y": "green", "z": "blue"}

    normalization_vector = objects.vector.Vector(MAX, MAX, MAX)

    def __init__(
        self, red: Union[int, float], green: Union[int, float], blue: Union[int, float]
    ):
        self.red = red
        self.green = green
        self.blue = blue

    def validate(self, value, hint=""):
        value = super().validate(value, hint=hint)
        if not (RGB.MIN <= value <= RGB.MAX):
            raise ValueError(
                VALUE_NOT_IN_RANGE(
                    self.__class__.__name__, hint, value, RGB.MIN, RGB.MAX
                )
            )
        return value

    @property
    def red(self) -> Union[int, float]:
        return self.x

    @red.setter
    def red(self, value: Union[int, float]):
        self.x = self.validate(value, hint="red")

    @property
    def green(self) -> Union[int, float]:
        return self.y

    @green.setter
    def green(self, value: Union[int, float]):
        self.y = self.validate(value, hint="green")

    @property
    def blue(self) -> Union[int, float]:
        return self.z

    @blue.setter
    def blue(self, value: Union[int, float]):
        self.z = self.validate(value, hint="blue")

    def as_colorsys_tuple(self) -> tuple[float, float, float]:
        return (self / self.normalization_vector).as_tuple()

    def as_hls(self) -> objects.hls.HLS:
        return objects.hls.HLS.from_tuple(
            (
                objects.vector.Vector.from_tuple(
                    colorsys.rgb_to_hls(*self.as_colorsys_tuple())
                )
                * objects.hls.HLS.normalization_vector
            ).as_tuple()
        )

    def as_hsv(self) -> objects.hsv.HSV:  #
        return objects.hsv.HSV.from_tuple(
            (
                objects.vector.Vector.from_tuple(
                    colorsys.rgb_to_hsv(*self.as_colorsys_tuple())
                )
                * objects.hsv.HSV.normalization_vector
            ).as_tuple()
        )


class COLOURS:
    BLACK = RGB(RGB.MIN, RGB.MIN, RGB.MIN)
    PURPLE = RGB(RGB.MAX / 2, 0, RGB.MAX / 2).normalize()
