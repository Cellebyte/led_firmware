/**
 * Runs led-firmware-backend with MicroPython for WebAssembly, started by firmware.ts.
 *
 * MicroPython keeps references in globalThis and frees them through the latest instance. So a second
 * one in the same thread breaks both, even if the first is not used anymore.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { loadMicroPython, type MicroPython } from '@micropython/micropython-webassembly-pyscript/micropython.mjs';
import { installManualClock } from './clock.ts';
import type { Message, Request, WorkerOptions } from './firmware.ts';

const STATE_FILE = 'state.json';

const { backend, device, state, manualClock } = workerData as WorkerOptions;
const send = (message: Message) => parentPort!.postMessage(message);
const onOutput = (output: string) => send({ output });

function copyModules(fs: MicroPython['FS'], from: string, to: string) {
  fs.mkdir(to);
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name !== '__pycache__') {
      copyModules(fs, join(from, entry.name), `${to}/${entry.name}`);
    } else if (entry.name.endsWith('.py') && entry.name !== 'secure.py') {
      // secure.py contains the password of the WLAN and is not needed here.
      fs.writeFile(`${to}/${entry.name}`, readFileSync(join(from, entry.name), 'utf8'));
    }
  }
}

const advance = manualClock ? installManualClock() : undefined;

const micropython = await loadMicroPython({ stdout: onOutput, stderr: onOutput, linebuffer: true });
const { FS: fs } = micropython;
copyModules(fs, backend, '/backend');
copyModules(fs, device, '/device');
fs.writeFile('/device/secure.py', 'wlan = password = "simulated"\n');
fs.writeFile(STATE_FILE, state);
micropython.registerJsModule('host', {
  // The driver compensates for a strip which expects red first, so these are its real colours.
  show: (address: number, length: number) => send({
    pixels: micropython._module.HEAPU8.slice(address, address + length),
  }),
});
micropython.runPython('import sys; sys.path[:] = ["/device", "/backend", ".frozen"]');
const simulator = micropython.pyimport('simulator') as {
  request(data: string, respond: (response: string) => void): void;
};
micropython.runPython('import main');

parentPort!.on('message', ({ id, http, milliseconds }: Request) => {
  if (http !== undefined) {
    simulator.request(http, result => send({ id, result }));
  } else if (milliseconds !== undefined) {
    advance?.(milliseconds);
    send({ id, result: '' });
  } else {
    send({ id, result: fs.readFile(STATE_FILE, { encoding: 'utf8' }) });
  }
});
send({ ready: true });
