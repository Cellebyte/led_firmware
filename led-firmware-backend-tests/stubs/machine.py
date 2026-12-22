class Pin:
    OUT = 1

    def __init__(self, *args):
        pass

    def off(self):
        pass


class WDT:
    def __init__(self, timeout):
        with open("wdt_timeout", "w") as file:
            file.write(str(timeout))

    def feed(self):
        with open("wdt_feeds", "a") as file:
            file.write(".")
