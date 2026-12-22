from collections import OrderedDict
import driver.led
import driver.store
from errors import IMPLEMENTATION_NEEDED, PUT_NOT_USEFUL
from objects.animation import Animation


class BaseAnimation:
    ANIMATION: Animation

    def __init__(
        self,
        store: driver.store.Store,
        leds: driver.led.LEDDriver,
    ):
        assert isinstance(store, driver.store.Store)
        assert isinstance(leds, driver.led.LEDDriver)
        assert isinstance(self.ANIMATION, Animation)
        self.store: driver.store.Store = store
        self.leds: driver.led.LEDDriver = leds

    def get_key(self, key):
        return "{}.{}".format(self.ANIMATION.value, key)

    def start(self):
        """Called when the animation is selected."""

    def apply(self, data: dict) -> bool:
        """Stores the options in data and returns whether one of them changed."""
        return False

    def update(self, data: dict):
        previous = dict(self.store.state)
        try:
            changed = self.apply(data)
        except Exception:
            # Do not keep the valid part of a rejected update.
            self.store.state = previous
            raise
        if not changed:
            raise ValueError(PUT_NOT_USEFUL)
        return self

    def as_dict(self):
        return OrderedDict([])

    def loop(self):
        raise NotImplementedError(IMPLEMENTATION_NEEDED)
