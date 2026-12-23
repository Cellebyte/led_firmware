# Serial port of the board, e.g. /dev/ttyUSB0. It is detected if this is empty.
device ?= /dev/ttyUSB0
baud_rate := 460800

micropython_version := 1.29.0
# Has to be supported by the MicroPython version, see ports/esp32/README.md there.
idf_version := 5.5.2
# The official firmware has no ROMFS, so there is an own board definition.
board := LED_STRIP
chip := esp32
flash_offset := 0x1000
# From ports/esp32/partitions-4MiB-romfs.csv of MicroPython. The files of the board are directly behind it.
romfs_offset := 0x1E0000
romfs_size := 131072
architecture := xtensawin

backend := led-firmware-backend
build := build
firmware := $(build)/$(board)-v$(micropython_version).bin
romfs := $(build)/led_firmware.romfs
micropython := $(build)/micropython-$(micropython_version)
venv := $(CURDIR)/.venv
esptool := $(venv)/bin/esptool --chip $(chip) --baud $(baud_rate) $(if $(device),--port $(device))
mpremote := $(venv)/bin/mpremote $(if $(device),connect $(device))
secure := $(wildcard $(CURDIR)/$(backend)/secure.py)

.PHONY: all build test firmware erase flash setup upload clean

all: build

# The compiler has to be of the same version as the firmware.
$(venv)/installed: Makefile
	python3 -m venv $(venv)
	$(venv)/bin/pip install --quiet "esptool==5.7.*" "mpremote==1.29.*" "mpy-cross==$(micropython_version).*"
	touch $@

# main.py and secure.py are not part of the ROMFS: MicroPython only starts main.py from the normal filesystem
# and secure.py must survive an upload. Do not use -O, it removes the asserts which validate values.
build: $(venv)/installed
	rm -rf $(build)/device
	cd $(backend) && find . -name "*.py" ! -path ./main.py ! -path ./secure.py | sed 's|^\./||; s|\.py$$||' | \
	while read -r module; do \
		output="$(CURDIR)/$(build)/device/$$module.mpy"; \
		mkdir -p "$$(dirname "$$output")" && \
		$(venv)/bin/mpy-cross -march=$(architecture) -o "$$output" "$$module.py" || exit 1; \
	done
	$(venv)/bin/mpremote romfs --output $(romfs) build $(build)/device
	@test $$(wc -c < $(romfs)) -le $(romfs_size) || { echo "$(romfs) is too big for its partition"; rm $(romfs); exit 1; }

test:
	PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -v -s led-firmware-backend-tests

$(micropython):
	mkdir -p $(build)
	curl --fail --location --output $@.tar.xz \
		https://github.com/micropython/micropython/releases/download/v$(micropython_version)/$(notdir $@).tar.xz
	rm -rf $@.part && mkdir $@.part
	tar -xJf $@.tar.xz --strip-components 1 -C $@.part
	rm $@.tar.xz
	mv $@.part $@

# MicroPython with a ROMFS. Needs Docker, the image with the compiler has several gigabytes.
firmware: | $(micropython)
	rm -rf $(micropython)/ports/esp32/build-$(board)
	docker run --rm --user "$$(id -u):$$(id -g)" --env HOME=/tmp --workdir /micropython \
		--volume "$(CURDIR)/$(micropython):/micropython" \
		--volume "$(CURDIR)/micropython/$(board):/$(board):ro" \
		espressif/idf:v$(idf_version) \
		sh -c "make -C mpy-cross && make -C ports/esp32 BOARD_DIR=/$(board)"
	cp $(micropython)/ports/esp32/build-$(board)/firmware.bin $(firmware)

# Deletes everything on the board, including the saved colours and secure.py.
erase: $(venv)/installed
	$(esptool) erase-flash

# Keeps the files on the board.
flash: build
	@test -f $(firmware) || { echo "$(firmware) is missing: run 'make firmware' or download it from GitHub, see README.md"; exit 1; }
	$(esptool) write-flash $(flash_offset) $(firmware) $(romfs_offset) $(romfs)

# Only needed once, and after changes of main.py or secure.py.
setup: $(venv)/installed
	$(if $(secure),,@echo "There is no $(backend)/secure.py, the one on the board is kept.")
	$(mpremote) run remove_old_modules.py + cp $(backend)/main.py $(secure) : + reset

# Replaces only the partition with the code, the running program does not matter.
upload: build
	$(esptool) write-flash $(romfs_offset) $(romfs)

clean:
	rm -rf $(build)
