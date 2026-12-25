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
npm run dev # http://localhost:8181 with a simulated device
```

To use a real device set its address in `led-firmware-frontend/.env.local`. `npm run dev:mock` still simulates one then.

```bash
LED_DEVICE_URL=http://192.168.1.20
```

The simulated device in `led-firmware-frontend/mock` runs `led-firmware-backend` with MicroPython for WebAssembly
and shows the LED strip at the bottom of the page. Only the hardware is replaced, see `mock/device`.
It restarts with its saved state when a Python file changes. The state is lost when the dev server stops.
It does not show how fast the ESP32 is or whether its memory is sufficient.

Keep the version of `@micropython/micropython-webassembly-pyscript` the same as `micropython_version` in the `Makefile`.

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
It stores the `steps` between each tick and the `length` of the snake. Its colours come from a [colour palette](#colour-palettes).
With `change_colour` it takes the next colour each time it starts over.
With `all_colours` it is split into parts which show all of them at once, the first one is its head.
The `length` and the `steps` have to be smaller than the number of LEDs. The `direction` is either `up` or `down`.

### breath

This is an animation which pulses between different colours.
Its colours come from a [colour palette](#colour-palettes). With `change_colour` it moves on to the next one after each pulse.

### hourglass

This is a timer. The sand runs through within `duration` seconds, then it blinks for 5 seconds and stays full.
`remaining` are the seconds left. It starts over when the animation is selected or its `duration` changes.
The grain next to the middle falls first, the others wait where they are. Several colours are layers of the sand. The `direction` is the one the sand falls in.

### particles

This shows one of the effects `fireworks`, `dripdrop`, `sparkler` or `pinball`, which is selected with `effect`.
All of them use the `speed` and the `density`, both from 1 to 100, and at most 30 particles.
The rockets, drops and balls take the colours in turn. Where rockets explode and drops land, the other colours are mixed in.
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

The examples use the address of the device:

```bash
export ENDPOINT=http://192.168.1.20/api/v1
```

The answers are JSON. If something is wrong, they contain the `code` and an `error`:

```json
{"code": 400, "error": "RGB red `256` not in 0 - 255"}
```

[openapi.yaml](openapi.yaml) describes the whole API.

### RGB Object

`red`, `green` and `blue` are required and go from 0 to 255.

```json
{"red": 135, "green": 0, "blue": 128}
```

### Animation Object

The `animation` is one of `snake`, `normal`, `breath`, `rainbow`, `hourglass`, `particles`, `off` and `manual`.

```json
{"animation": "snake"}
```

### Colour Palettes

The colours of the animations are stored in palettes. There are 4 palettes with 7 slots each, both are counted from 1.
In the web interface, select a colour and use the colour wheel or enter a 3- or 6-digit hex value.
Press Enter or leave the hex field to save it.
A slot contains one colour or is empty. The colours are kept after a restart, changes are saved within 5 seconds.

An animation does not contain colours itself. It points to a palette and to some of its slots:

- `palette_selector` is the number of the palette.
- `colour_selectors` is the list of the slots, in the order they are used.
  `normal` takes exactly one, `snake`, `breath`, `hourglass` and `particles` take 1 to 16. A slot may be repeated.

So changing a colour in a palette immediately changes every animation which uses its slot.
An empty slot is shown as black. `rainbow`, `off` and `manual` do not use palettes.

At first only slot 1 of each palette is filled, with purple. If it is empty when the device starts, it becomes purple again.

| Method | Path | |
|---|---|---|
| `GET` | `/palettes/` | number of palettes and slots |
| `GET` | `/palettes/{palette}/` | all colours of a palette |
| `GET` | `/palettes/{palette}/colours/` | the same |
| `POST` | `/palettes/{palette}/colours/` | store a colour in the first empty slot |
| `DELETE` | `/palettes/{palette}/colours/` | empty all slots |
| `GET` | `/palettes/{palette}/colours/{slot}/` | one colour |
| `POST` | `/palettes/{palette}/colours/{slot}/` | store a colour in this slot, replaces the previous one |
| `DELETE` | `/palettes/{palette}/colours/{slot}/` | empty this slot |

A palette which does not exist and an empty slot are answered with `404`.
A slot outside of 1 to 7, an invalid colour and adding a colour to a full palette are answered with `400`.

For example, let the snake alternate between red and blue. First look at what is there:

```bash
curl "$ENDPOINT/palettes/"
{"colour_palettes": [1, 2, 3, 4], "amount": 4, "slots": 7}
curl "$ENDPOINT/palettes/1/"
{"1": {"red": 128, "green": 0, "blue": 128}}
```

Add red to the first empty slot, the answer contains its number. Then store blue in slot 5:

```bash
curl -X POST -d '{"red": 255, "green": 0, "blue": 0}' "$ENDPOINT/palettes/1/colours/"
{"2": {"red": 255, "green": 0, "blue": 0}}
curl -X POST -d '{"red": 0, "green": 0, "blue": 255}' "$ENDPOINT/palettes/1/colours/5/"
{"red": 0, "green": 0, "blue": 255}
```

Use both slots for the snake and start it:

```bash
curl -X PUT -d '{"palette_selector": 1, "colour_selectors": [2, 5], "change_colour": true}' "$ENDPOINT/animation/snake"
{"length": 30, "steps": 1, "direction": "up", "all_colours": false, "colour_selectors": [2, 5], "palette_selector": 1, "current_colour": {"red": 255, "green": 0, "blue": 0}, "change_colour": true}
curl -X PUT -d '{"animation": "snake"}' "$ENDPOINT/animation/"
{"animation": "snake"}
```

Deleting returns the removed colours. It does not check whether an animation still uses them:

```bash
curl -X DELETE "$ENDPOINT/palettes/1/colours/5/"
{"red": 0, "green": 0, "blue": 255}
curl "$ENDPOINT/palettes/1/colours/5/"
{"code": 404, "error": "Colour unavailable!"}
```

### :: [GET,POST] /leds/?

Sets all LEDs and switches to the animation `manual`. Reading all of them at once is not supported.

```bash
curl -X POST -d '{"red": 0, "green": 255, "blue": 0}' "$ENDPOINT/leds/"
{"red": 0, "green": 255, "blue": 0}
curl "$ENDPOINT/leds/"
{"code": 501, "error": "All not supported."}
```

### :: [GET,POST] /leds/{unit}/?

Gets and sets one LED, counted from 0. Setting it switches to the animation `manual`.

```bash
curl -X POST -d '{"red": 0, "green": 0, "blue": 255}' "$ENDPOINT/leds/3/"
{"red": 0, "green": 0, "blue": 255}
curl "$ENDPOINT/leds/3/"
{"red": 0, "green": 0, "blue": 255}
```

### :: [GET] /lens/?

The numbers of the first and the last LED.

```bash
curl "$ENDPOINT/lens/"
{"first": 0, "last": 431}
```

### :: [GET,PUT] /animation/?

Gets and sets the running animation.

```bash
curl -X PUT -d '{"animation": "breath"}' "$ENDPOINT/animation/"
{"animation": "breath"}
curl "$ENDPOINT/animation/"
{"animation": "breath"}
```

### :: [GET,PUT] /animation/{animation}

Gets and sets the options of an animation, it does not have to be the running one. Options which are left out stay as they are.
An update without a change is an error.

```bash
curl "$ENDPOINT/animation/rainbow"
{"period": 5}
curl -X PUT -d '{"period": 10}' "$ENDPOINT/animation/rainbow"
{"period": 10}
curl -X PUT -d '{"period": 10}' "$ENDPOINT/animation/rainbow"
{"code": 400, "error": "Nothing useful provided for update!"}
```
