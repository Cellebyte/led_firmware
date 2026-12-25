"""WLAN which is always connected."""
STA_IF = 0


class WLAN:
    def __init__(self, interface):
        pass

    def active(self, state):
        pass

    def isconnected(self):
        return True

    def disconnect(self):
        pass

    def ifconfig(self):
        return ("127.0.0.1", "255.0.0.0", "127.0.0.1", "127.0.0.1")
