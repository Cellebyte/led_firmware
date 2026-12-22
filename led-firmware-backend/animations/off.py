from objects.animation import Animation
from objects.rgb import COLOURS

from .base import BaseAnimation


class Off(BaseAnimation):
    ANIMATION: Animation = Animation("off")

    def loop(self):
        self.leds.set_all(COLOURS.BLACK)

    def as_dict(self):
        return {}
