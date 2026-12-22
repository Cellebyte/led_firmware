# This file is executed on every boot (including wake-boot from deepsleep)
# uos.dupterm(None, 1) # disable REPL on UART(0)

REDUCED_FEATURESET = True
import os

if getattr(os.uname(), "sysname") == "esp32":
    REDUCED_FEATURESET = False
try:
    import esp

    esp.osdebug(None)
except ImportError:
    REDUCED_FEATURESET = False
    pass

# import machine
import micropython
import secure
import uasyncio

from animations.manual import Manual
from animations.off import Off
from apiserver.api import API
from apiserver.handlers.animation_handler import AnimationHandler
from apiserver.handlers.gc_handler import GCHandler
from apiserver.handlers.led_handler import LEDHandler
from apiserver.handlers.len_handler import LenHandler
from driver.led import LEDDriver
from driver.store import Store
from webserver.http import HTTPServer

# machine.freq(160000000)

WATCHDOG_MS = 8000

if __name__ == "__main__":
    micropython.alloc_emergency_exception_buf(100)

    store = Store()
    led_driver = LEDDriver(432, 1, store=store, channel_mode=LEDDriver.ChannelMode.GRB)
    led_driver.register_animation(Off(store, led_driver))
    led_driver.register_animation(Manual(store, led_driver))
    api = API()
    api.register_handler(LEDHandler(led_driver))
    api.register_handler(LenHandler(led_driver))
    api.register_handler(AnimationHandler(led_driver))
    api.register_handler(GCHandler())

    if not REDUCED_FEATURESET:
        from animations.breath import Breath
        from animations.hourglass import Hourglass
        from animations.normal import Normal
        from animations.particles import Particles
        from animations.snake import Snake
        from animations.rainbow import Rainbow
        from apiserver.handlers.colour_palettes_handler import ColourPalettesHandler
        from driver.colour_palettes import ColourPalettes

        colour_palettes = ColourPalettes(store=store, slots=7, amount=4)
        led_driver.register_animation(Snake(store, led_driver, colour_palettes))
        led_driver.register_animation(Normal(store, led_driver, colour_palettes))
        led_driver.register_animation(Breath(store, led_driver, colour_palettes))
        led_driver.register_animation(Rainbow(store, led_driver))
        led_driver.register_animation(Hourglass(store, led_driver, colour_palettes))
        led_driver.register_animation(Particles(store, led_driver, colour_palettes))
        api.register_handler(ColourPalettesHandler(colour_palettes))

    with HTTPServer(
        secure.wlan,
        secure.password,
        80,
        handler=api,
        allowed_clients=getattr(secure, "allowed_clients", ()),
    ) as http_server:
        led_driver.reset()
        led_driver.write()

        async def main(http_server: HTTPServer, led_driver: LEDDriver):
            if getattr(secure, "watchdog", False):
                from machine import WDT

                # Cannot be stopped anymore, not even by leaving the program.
                print("watchdog enabled")
                led_driver.watchdog = WDT(timeout=WATCHDOG_MS)
            uasyncio.create_task(led_driver.start())
            uasyncio.create_task(store.start())
            uasyncio.create_task(http_server.keep_connected())
            await http_server.start()
            while True:
                await uasyncio.sleep_ms(10_000)

        try:
            uasyncio.run(main(http_server, led_driver))
        except KeyboardInterrupt:
            print("closing")
        finally:
            loop = uasyncio.get_event_loop()
            loop.stop()
            loop.close()
