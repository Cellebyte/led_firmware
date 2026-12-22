from typing import Union

from neopixel import NeoPixel


class CustomNeoPixel(NeoPixel):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.changed = True
        self.fill_colour = None

    def fill(self, v: tuple[int, int, int]):
        if v == self.fill_colour:
            return
        super().fill(v)
        self.fill_colour = v
        self.changed = True

    def clear(self):
        self.buf[:] = bytes(len(self.buf))
        self.fill_colour = None
        self.changed = True

    def write(self):
        super().write()
        self.changed = False

    def __setitem__(
        self,
        i: Union[int, slice],
        v: Union[
            list[tuple[int, int, int]],
            tuple[int, int, int],
        ],
    ):
        self.changed = True
        self.fill_colour = None
        if isinstance(i, slice):
            start, stop, step = i.indices(self.n)
            for val_i, in_i in enumerate(range(start, stop, step)):
                super().__setitem__(in_i, v[val_i])
        else:
            super().__setitem__(i, v)

    def __getitem__(
        self, i: Union[int, slice]
    ) -> Union[list[tuple[int, int, int]], tuple[int, int, int]]:
        if isinstance(i, slice):
            # MicroPython does not support super() inside of a comprehension.
            get_pixel = super().__getitem__
            return [
                get_pixel(in_i)
                for in_i in range(*i.indices(len(self.buf) // self.bpp))
            ]
        return super().__getitem__(i)
