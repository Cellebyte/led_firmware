# led-firmware

Make sure you have a board with a WLAN module.

## Installation of MicroPython for ESP8266 Boards

Tutorial:
[https://docs.micropython.org/en/latest/esp8266/tutorial/intro.html](https://docs.micropython.org/en/latest/esp8266/tutorial/intro.html)

Download for ESP8266:
[http://micropython.org/download/#esp8266](http://micropython.org/download/#esp8266)

## Installation of MicroPython for Arduino Nano RP2040 Connect.

Tutorial:
[http://docs.micropython.org/en/latest/esp8266/tutorial/intro.html#intro](http://docs.micropython.org/en/latest/esp8266/tutorial/intro.html#intro)

> NOTE: The device is normally called `/dev/ttyACM0` instead of `/dev/ttyUSB0`

Download:
[https://micropython.org/download/?port=rp2](https://micropython.org/download/?port=rp2)

## Installation of MicroPython for ESP32 Boards

Tutorial:
[http://docs.micropython.org/en/latest/esp32/tutorial/intro.html#esp32-intro](http://docs.micropython.org/en/latest/esp32/tutorial/intro.html#esp32-intro)

Download:
[https://micropython.org/download/esp32/](https://micropython.org/download/esp32/)

The Makefile installs the tools it needs into `.venv` and does this for an ESP32-WROOM:

```bash
make firmware # builds MicroPython with a ROMFS, only needed once
make erase    # only for a new board, deletes everything on it
make flash    # MicroPython and the code of this repository, keeps the files on the board
make setup    # only once: main.py and secure.py
make upload   # only the code, after every change
```

`make upload` replaces the ROMFS, a partition of the flash which only contains the compiled code.
It is executed from there and not copied into the RAM first, which leaves about 30 KB more for everything else.
Only `main.py`, `secure.py` and the saved state are in the normal filesystem.
`make setup` copies the first two, see [How-To Start](#how-to-start), and removes modules of older uploads.
Run it again after changes of these two files.

The official MicroPython for the ESP32 has no ROMFS and ignores the uploaded code.
The board definition in `micropython/LED_STRIP` adds it. `make firmware` needs Docker and downloads several gigabytes.
Without Docker, download `micropython-led-strip` from a run of the `firmware` workflow on GitHub and unpack it into `build/`.

Set the serial port if the board is not found, e.g. `make upload device=/dev/cu.usbserial-0001`.
Turn off the `watchdog` before `make setup`, otherwise it restarts the board in between. `make upload` works with it.

## General

This project is built with micropython for either the ESP8266 NodeMCU, ESP32 NodeMCU or in the future with micropython for
the Arduino Nano RP2040H.


## Known Issues

1. Implementation of the `HEAD` function is missing
1. Implement `Content-Type: application/json` for Requests.
1. Implement `Accept: ` for Requests.
1. Moar Animations
1. Implement a way of streaming the current colour of each LED of the connected stripe.

## How-To Start

MicroPython starts `main.py`, which only runs `app.py`.
From there it is separated by api objects and handling
the http server and the led driver as well as the store module.
It needs a `secure.py` next to it, which is not part of the repository:

```python
wlan = "<ssid>"
password = "<password>"

# Optional: only these addresses may use the API, e.g. the reverse proxy.
allowed_clients = ("192.168.1.10",)
# Optional: restart the device if it hangs for 8 seconds.
watchdog = True
```

`allowed_clients` compares the address of the direct client, so use the one of the proxy and not of the browser.
Everyone else gets a `403`. It neither encrypts nor authenticates the requests.

The `watchdog` cannot be stopped once it runs. Leaving the program with Ctrl-C restarts the device, so keep it off during development.

```tree
led-firmware-backend
├── main.py      # starts app.py
├── app.py       # creates and connects everything
├── animations   # one module per animation
├── apiserver    # routing and the handlers of the API
├── driver       # LEDs, colour palettes and the persisted state
├── errors
├── objects      # RGB, HSV, HLS, Animation, Direction
└── webserver    # HTTP server and WLAN connection
```

The animations advance in ticks of 20 milliseconds. A tick which could not be displayed in time is caught up.

The LEDs start without waiting for the WLAN. The connection is established and restored in the background.

## Tests

The tests in `led-firmware-backend-tests` run the backend with the Unix version of MicroPython and stubs for the hardware.

```bash
brew install micropython
make test # or MICROPYTHON=/path/to/micropython make test
```

Run `make build` before to also test the content of the ROMFS.

## The Frontend

```bash
cd led-firmware-frontend
npm install
npm run dev:mock # http://localhost:8181 with an in-memory mock of the API, no device needed
```

To use a real device set its address in `led-firmware-frontend/.env.local` and start `npm run dev`:

```bash
LED_DEVICE_URL=http://192.168.1.20
```

The mock in `led-firmware-frontend/mock` takes its routes and validation from `openapi.yaml`. State and limits of the
firmware are added in `backend.ts`, operations missing there are answered with an example. Its state is lost on restart.

It also runs the animations and shows the LED strip at the bottom of the page. `strip.ts` and `effects.ts`
are copies of `led-firmware-backend/animations`, so change both.

The API client `led-firmware-frontend/src/types/api.ts` is generated from `openapi.yaml`, so do not edit it.
Starting or building the frontend updates it, `./gen_fetch_frontend_client.sh` does it separately. Commit the result.

`npm run build` writes the website to `led-firmware-frontend/dist`. Serve it from the same origin as the API, e.g. with nginx:

```nginx
root /path/to/led-firmware-frontend/dist;

location / {
    try_files $uri /index.html;
}

location /api/v1/ {
    proxy_pass http://192.168.1.20;
    proxy_http_version 1.1; # the device rejects HTTP/1.0
}
```

## The Store Module

`driver.store.Store` is handling all the state keeping between reboots.
This keeps the colours and necessary data from the animations persisted onto the Microcontroller.
If the state changed it dumps it to disk at most every 5 seconds. This is working as redisdump.
The state is written to `state.json.tmp` first and then renamed, so losing power while writing keeps the previous state.
A corrupt `state.json` is ignored and replaced with the defaults.

## The LEDDriver

`driver.led.LedDriver` is handling the LEDs. It manages the setting of LEDs which animation is currently in control and
also what animations are registered and available to the driver.

## Animations

### snake

This is an animation which runs a connected length of leds through the led strip.
It stores the `steps` between each tick the `length` of the snake and the `colour`.
The `length` and the `steps` have to be smaller than the number of LEDs. The `direction` is either `up` or `down`.

### breath

This is an animation which pulses between different colours.
It stores up to 6 `colours` and transitions between them.

### hourglass

This is a timer. The sand runs through within `duration` seconds, then it blinks for 5 seconds and stays full.
`remaining` are the seconds left. It starts over when the animation is selected or its `duration` changes.
Several colours are layers of the sand. The `direction` is the one the sand falls in.

### particles

This shows one of the effects `fireworks`, `dripdrop`, `sparkler` or `pinball`, which is selected with `effect`.
All of them use the `speed` and the `density`, both from 1 to 100, and at most 30 particles.
The ground is at the first LED for the `direction` `up` and at the last one for `down`.

### off

This shows always `RGB(0,0,0)`. The off state.

### normal

This is a normal colour selector which sets the colour of all LEDs at once and is persisted between reboots.

### manual

This mode is automatically activated when the `/leds/` and the `/leds/{unit}` endpoint is used.
It does nothing directly with the LEDs except displaying the current state of each NeoPixel.

## API

Request bodies are limited to 512 bytes (`413`) and request headers to 2048 bytes (`431`).
A request which is not completely received within 5 seconds is answered with `408`.

The API does not send CORS headers. Serve it and the frontend from the same origin, e.g. behind a reverse proxy.

### RGB Object

```json
{
    "green": 0,
    "blue": 128,
    "red": 135
}
```

### HSL Object
```jsonc
// this is missing and only internally used currently.
// RGB is convertible to HSL and it also works the other way around.
```

### Animation Object
```jsonc
// animation.SUPPORTED = ["snake", "normal", "breath", "rainbow", "hourglass", "particles", "off", "manual"]
{
    "animation": "snake"
}
```
### :: [GET,POST] /leds/?

Gets and sets all LEDs.

```bash
export ENDPOINT=127.0.2.1
curl -X GET "$ENDPOINT/leds"
{"error": "scraping data of all leds is not supported"}
```

```bash
export ENDPOINT=127.0.2.1
curl -d '{ "red": 0, "green": 255, "blue": 0}' -X POST "$ENDPOINT/leds"
{"green": 255, "blue": 0, "red": 0}
```

### :: [GET,POST] /leds/{unit}/?

Gets and sets LED by unit.

```bash
export ENDPOINT=127.0.2.1
curl -X GET "$ENDPOINT/leds/0"
{"green": 255, "blue": 0, "red": 0}
```

```bash
export ENDPOINT=127.0.2.1
curl -d '{ "red": 0, "green": 255, "blue": 0}' -X POST "$ENDPOINT/leds/0"
{"green": 255, "blue": 0, "red": 0}
```

### :: [GET] /lens/?

```bash
export ENDPOINT=127.0.2.1
curl -X GET "$ENDPOINT/lens"
{"first": 0, "last": 143}
```
### :: [GET,PUT] /animation/?

```bash
export ENDPOINT=127.0.2.1
curl -X GET "$ENDPOINT/animation"
{"animation": "manual"}
```

```bash
export ENDPOINT=127.0.2.1
curl -d '{"animation": "snake"}' -X PUT "$ENDPOINT/animation"
{"animation": "snake"}
```

### :: [GET,PUT] /animation/{Animation.SUPPORTED}/?

```bash
export ENDPOINT=127.0.2.1
curl -X GET "$ENDPOINT/animation/snake"
{"colour": {"green": 0, "blue": 128, "red": 135}, "steps": 1, "length": 53}
```

```bash
export ENDPOINT=127.0.2.1
curl -d {"steps": 2} -X PUT "$ENDPOINT/animation/snake"
{"colour": {"green": 0, "blue": 128, "red": 135}, "steps": 2, "length": 53}
curl -d {"steps": 2} -X PUT "$ENDPOINT/animation/snake"
{"error": "Nothing useful provided for update!"}
```
