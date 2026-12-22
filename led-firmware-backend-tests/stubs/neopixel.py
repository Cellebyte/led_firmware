class NeoPixel:
    def __init__(self, pin, n, bpp=3, timing=1):
        self.n = n
        self.bpp = bpp
        self.buf = bytearray(n * bpp)
        self.writes = 0

    def __len__(self):
        return self.n

    def __setitem__(self, i, v):
        for k in range(self.bpp):
            self.buf[i * self.bpp + k] = v[k]

    def __getitem__(self, i):
        return tuple(self.buf[i * self.bpp + k] for k in range(self.bpp))

    def fill(self, v):
        for i in range(self.n):
            for k in range(self.bpp):
                self.buf[i * self.bpp + k] = v[k]

    def write(self):
        self.writes += 1
