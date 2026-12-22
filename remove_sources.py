"""Executed on the board by `make upload`.

MicroPython prefers the source to the compiled module, so an outdated source has to be removed.
"""
import os


def remove_sources(directory):
    names = os.listdir(directory or "/")
    for name in names:
        path = directory + "/" + name
        if os.stat(path)[0] & 0x4000:
            remove_sources(path)
        elif name.endswith(".py") and name[:-3] + ".mpy" in names:
            print("rm", path)
            os.remove(path)


remove_sources(os.getcwd().rstrip("/"))
