"""WLAN which is connected while the file `wlan_up` exists."""
import os

STA_IF = 0


class WLAN:
    def __init__(self, interface):
        pass

    def active(self, state):
        pass

    def isconnected(self):
        try:
            os.stat("wlan_up")
            return True
        except OSError:
            return False

    def connect(self, essid, password):
        # Same error as on the ESP32 while it is still connecting.
        raise OSError("Wifi Internal Error")

    def disconnect(self):
        pass

    def ifconfig(self):
        return ("127.0.0.1", "255.0.0.0", "127.0.0.1", "127.0.0.1")
