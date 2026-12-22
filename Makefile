# Serial port of the board, e.g. /dev/ttyUSB0. It is detected if this is empty.
device ?=
baud_rate := 460800

# Other boards are listed at https://micropython.org/download/
micropython_version := 1.29.0
firmware := ESP32_GENERIC-20260824-v$(micropython_version).bin
chip := esp32
flash_offset := 0x1000
architecture := xtensawin

backend := led-firmware-backend
build := build
venv := $(CURDIR)/.venv
esptool := $(venv)/bin/esptool --chip $(chip) --baud $(baud_rate) $(if $(device),--port $(device))
mpremote := $(venv)/bin/mpremote $(if $(device),connect $(device))
secure := $(wildcard $(CURDIR)/$(backend)/secure.py)

.PHONY: all build test erase flash upload clean

all: build

# The compiler has to be of the same version as the firmware.
$(venv)/installed: Makefile
	python3 -m venv $(venv)
	$(venv)/bin/pip install --quiet "esptool==5.7.*" "mpremote==1.29.*" "mpy-cross==$(micropython_version).*"
	touch $@

# MicroPython only starts main.py as source. Do not use -O, it removes the asserts which validate values.
build: $(venv)/installed
	rm -rf $(build)/device
	cd $(backend) && find . -name "*.py" ! -path ./main.py ! -path ./secure.py | sed 's|^\./||; s|\.py$$||' | \
	while read -r module; do \
		output="$(CURDIR)/$(build)/device/$$module.mpy"; \
		mkdir -p "$$(dirname "$$output")" && \
		$(venv)/bin/mpy-cross -march=$(architecture) -o "$$output" "$$module.py" || exit 1; \
	done
	cp $(backend)/main.py $(build)/device/

test:
	PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -v -s led-firmware-backend-tests

$(build)/$(firmware):
	mkdir -p $(build)
	curl --fail --location --output $@.part https://micropython.org/resources/firmware/$(firmware)
	mv $@.part $@

# Deletes everything on the board, including the saved colours and secure.py.
erase: $(venv)/installed
	$(esptool) erase-flash

flash: $(venv)/installed $(build)/$(firmware)
	$(esptool) write-flash $(flash_offset) $(build)/$(firmware)

upload: build
	$(if $(secure),,@echo "There is no $(backend)/secure.py, the one on the board is kept.")
	cd $(build)/device && $(mpremote) cp -r * $(secure) : + run $(CURDIR)/remove_sources.py + reset

clean:
	rm -rf $(build)
