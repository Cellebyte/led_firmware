/**
 * Simulates the device: led-firmware-backend runs in a worker, see worker.ts.
 *
 * Only the hardware is replaced, see the modules in `device`.
 */
import { resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { ColourPalette, RGB } from '../src/types/api';

export const API_PREFIX = '/api/v1';
export const BACKEND = resolve(import.meta.dirname, '../../led-firmware-backend');
export const DEVICE = resolve(import.meta.dirname, 'device');

const STATE_TIMEOUT_MS = 1000;

export interface FirmwareResponse {
  status: number;
  body: object;
}

export interface FirmwareOptions {
  palettes?: Record<number, ColourPalette>;
  /** Content of the state file of an earlier run, replaces the palettes. */
  state?: string;
  /** The time stands still until `advance` is called. */
  manualClock?: boolean;
  /** Receives red, green and blue of each LED whenever they are sent to the strip. */
  onFrame?: (pixels: Uint8Array) => void;
  onOutput?: (line: string) => void;
}

export interface WorkerOptions {
  backend: string;
  device: string;
  state: string;
  manualClock: boolean;
}

/** Without `http` and `milliseconds` it asks for the saved state. */
export interface Request {
  id: number;
  http?: string;
  milliseconds?: number;
}

export type Message = { ready: true } | { pixels: Uint8Array } | { output: string } | { id: number, result: string };

const rgb = (red: number, green: number, blue: number): RGB => ({ red, green, blue });

// The firmware only fills slot 1 of each palette, more colours make the UI easier to try out.
const demoPalettes: Record<number, ColourPalette> = {
  1: { 1: rgb(128, 0, 128), 2: rgb(255, 90, 23), 3: rgb(0, 160, 255) },
  2: { 1: rgb(255, 0, 0), 2: rgb(0, 255, 0), 3: rgb(0, 0, 255), 4: rgb(255, 255, 0) },
  3: { 1: rgb(135, 206, 235), 2: rgb(173, 216, 230) },
  4: { 1: rgb(128, 0, 128) },
};

const createState = (palettes: Record<number, ColourPalette>) => JSON.stringify(Object.fromEntries(
  Object.entries(palettes).flatMap(([palette, colours]) => Object.entries(colours)
    .map(([slot, colour]) => [`palette.${palette}.colours.${slot}`, colour])),
));

export async function startFirmware({
  palettes = demoPalettes, state = createState(palettes), manualClock = false, onFrame, onOutput,
}: FirmwareOptions = {}) {
  const workerData: WorkerOptions = {
    backend: BACKEND, device: DEVICE, state, manualClock,
  };
  const worker = new Worker(resolve(import.meta.dirname, 'worker.ts'), { workerData });
  const pending = new Map<number, { fulfil: (result: string) => void, reject: (error: Error) => void }>();
  let pixels = new Uint8Array();
  let lastId = 0;
  let ready = false;
  let failure: Error | undefined;

  function fail(error: Error) {
    failure ??= error;
    pending.forEach(({ reject }) => reject(failure!));
    pending.clear();
  }

  await new Promise<void>((fulfil, reject) => {
    worker.on('message', (message: Message) => {
      if ('ready' in message) {
        ready = true;
        fulfil();
      } else if ('output' in message) {
        onOutput?.(message.output);
      } else if ('pixels' in message) {
        pixels = new Uint8Array(message.pixels);
        onFrame?.(pixels);
      } else {
        pending.get(message.id)?.fulfil(message.result);
        pending.delete(message.id);
      }
    });
    worker.on('error', (error: Error) => {
      if (ready) onOutput?.(`stopped: ${error}`);
      fail(error);
      reject(error);
    });
    worker.on('exit', () => fail(new Error('The firmware is stopped.')));
  });

  function call(request: Omit<Request, 'id'>) {
    return new Promise<string>((fulfil, reject) => {
      if (failure) {
        reject(failure);
        return;
      }
      lastId += 1;
      pending.set(lastId, { fulfil, reject });
      worker.postMessage({ id: lastId, ...request });
    });
  }

  return {
    /** Red, green and blue of each LED. */
    get pixels() { return pixels; },
    /** What the backend has saved, it does so every 5 seconds. */
    readState() {
      let timeout: NodeJS.Timeout;
      return Promise.race([
        call({}),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(new Error('The firmware hangs.')), STATE_TIMEOUT_MS);
        }),
      ]).finally(() => clearTimeout(timeout));
    },
    /** Only for the manual clock. */
    advance: (milliseconds: number) => call({ milliseconds }),
    async request(method: string, path: string, body = ''): Promise<FirmwareResponse> {
      const { length } = new TextEncoder().encode(body);
      const response = await call({ http: `${method} ${path} HTTP/1.1\r\nContent-Length: ${length}\r\n\r\n${body}` });
      const [head, content] = response.split('\r\n\r\n');
      if (content === undefined) throw new Error('The firmware closed the connection, see its output.');
      return { status: Number(head.split(' ')[1]), body: JSON.parse(content) };
    },
    async stop() {
      await worker.terminate();
    },
  };
}

export type Firmware = Awaited<ReturnType<typeof startFirmware>>;
