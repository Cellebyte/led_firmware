import json
import os
from collections import OrderedDict
from typing import Any

import uasyncio
from errors import CORRUPT_STATE_FILE, MISSING_STATE_FILE, STATE_NOT_STORED


class Store:
    state_file = "state.json"
    temp_file = "state.json.tmp"
    # Limits how often the flash is written.
    interval_ms = 5000

    def __init__(self) -> None:
        self.state = self.load_state()
        self.changed = False

    def load_state(self) -> dict:
        try:
            with open(self.state_file, "r") as file:
                return json.load(file)
        except OSError as e:
            print(MISSING_STATE_FILE.format(e))
        except ValueError as e:
            print(CORRUPT_STATE_FILE.format(e))
        return {}

    async def start(self):
        while True:
            self.store_changes()
            await uasyncio.sleep_ms(self.interval_ms)

    def save(self, key: str, objects: Any):
        if isinstance(objects, OrderedDict):
            objects = dict(objects)
        if key not in self.state or self.state[key] != objects:
            self.state[key] = objects
            self.changed = True

    def delete(self, key: str) -> Any:
        if key in self.state:
            self.changed = True
        return self.state.pop(key, None)

    def load(self, key: str, default: Any) -> Any:
        return self.state.get(key, default)

    def store_state(self):
        # Losing power while writing must not damage the current state file.
        with open(self.temp_file, "w") as file:
            file.write(json.dumps(self.state))
        os.rename(self.temp_file, self.state_file)

    def store_changes(self):
        if not self.changed:
            return
        try:
            self.store_state()
            self.changed = False
            print("State is Updated!")
        except OSError as e:
            print(STATE_NOT_STORED.format(e))
