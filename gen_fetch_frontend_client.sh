#!/usr/bin/env bash
set -e

npm --prefix "$(dirname "$0")/led-firmware-frontend" run generate:api
