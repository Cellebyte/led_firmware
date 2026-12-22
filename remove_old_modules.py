"""Executed on the board by `make upload`.

MicroPython prefers the normal filesystem to the ROMFS, so older copies of the modules have to be removed from there.
"""
import os

ROMFS = "/rom"


def exists(path):
    try:
        os.stat(path)
        return True
    except OSError:
        return False


def remove(path):
    if os.stat(path)[0] & 0x4000:
        for name in os.listdir(path):
            remove(path + "/" + name)
        os.rmdir(path)
    else:
        os.remove(path)
    print("rm", path)


for entry in os.listdir(ROMFS):
    name = entry.rsplit(".", 1)[0]
    for old in ("/" + name, "/" + name + ".py", "/" + name + ".mpy"):
        if exists(old):
            remove(old)
