"""The pins of the simulated board, what is sent to the LEDs is shown by the website."""
import host
import uctypes


class Pin:
    OUT = 1

    def __init__(self, *args):
        pass

    def init(self, *args):
        pass

    def off(self):
        pass


def bitstream(pin, encoding, timing, buf):
    host.show(uctypes.addressof(buf), len(buf))
