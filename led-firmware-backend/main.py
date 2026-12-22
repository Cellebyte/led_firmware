# This file is executed on every boot (including wake-boot from deepsleep)
# MicroPython does not look for it in the ROMFS, so it only starts the program.
# uos.dupterm(None, 1) # disable REPL on UART(0)
import app

app.run()
