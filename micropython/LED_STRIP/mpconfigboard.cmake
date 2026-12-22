# ESP32_GENERIC with a ROMFS, the paths are relative to ports/esp32 of MicroPython.
include(boards/ESP32_GENERIC/mpconfigboard.cmake)

list(APPEND SDKCONFIG_DEFAULTS
    ${MICROPY_BOARD_DIR}/sdkconfig.board
)
