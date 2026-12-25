import {
  afterEach, beforeEach, describe, expect, it,
} from 'vitest';
import { createContract, readSpec } from '../../mock/contract';
import { API_PREFIX, startFirmware, type Firmware } from '../../mock/firmware';

const red = { red: 200, green: 0, blue: 0 };
const green = { red: 0, green: 200, blue: 0 };

describe('simulated firmware', () => {
  let firmware: Firmware;

  beforeEach(async () => {
    firmware = await startFirmware({ palettes: { 1: { 1: red, 2: green } }, manualClock: true });
  });

  afterEach(() => firmware.stop());

  const run = (seconds: number) => firmware.advance(seconds * 1000);

  async function request(method: string, path: string, body?: object) {
    const response = firmware.request(method, API_PREFIX + path, body && JSON.stringify(body));
    await run(0.05);
    return response;
  }

  const led = (index: number) => Array.from(firmware.pixels.subarray(index * 3, index * 3 + 3));

  it('shows the real colours of the strip', async () => {
    await run(0.1);
    expect(firmware.pixels).toHaveLength(416 * 3);
    expect(led(415)).toEqual([200, 0, 0]);
    await request('POST', '/palettes/1/colours/1/', green);
    await run(0.1);
    expect(led(0)).toEqual([0, 200, 0]);
  });

  it('drains the hourglass from the middle', async () => {
    await request('PUT', '/animation/hourglass', { duration: 10 });
    await request('PUT', '/animation/', { animation: 'hourglass' });
    await run(5);
    const lit = Array.from({ length: 416 }, (_, index) => index).filter(index => led(index).some(channel => channel > 0));
    expect(lit).toHaveLength(208);
    expect([led(0), led(208), led(415)]).toEqual([[200, 0, 0], [0, 0, 0], [200, 0, 0]]);
  });

  it('continues with the saved state after a restart', async () => {
    await request('PUT', '/animation/', { animation: 'snake' });
    await run(6);
    const state = await firmware.readState();
    await firmware.stop();
    firmware = await startFirmware({ state, manualClock: true });
    expect((await request('GET', '/animation/')).body).toEqual({ animation: 'snake' });
    expect((await request('GET', '/palettes/1/')).body).toEqual({ 1: red, 2: green });
  });

  it('answers as described in openapi.yaml', async () => {
    const operations = createContract(readSpec());
    const answered = new Set<string>();
    const animations = ['normal', 'snake', 'breath', 'rainbow', 'hourglass', 'particles'];
    const requests: [string, string, object?][] = [
      ['GET', '/palettes/'],
      ['GET', '/palettes/1/'],
      ['GET', '/palettes/9/'],
      ['GET', '/palettes/1/colours/'],
      ['POST', '/palettes/1/colours/', green],
      ['GET', '/palettes/1/colours/2/'],
      ['POST', '/palettes/1/colours/2/', red],
      ['DELETE', '/palettes/1/colours/2/'],
      ['DELETE', '/palettes/2/colours/'],
      ['GET', '/animation/'],
      ['PUT', '/animation/', { animation: 'off' }],
      ...animations.map((animation): [string, string] => ['GET', `/animation/${animation}`]),
      ['PUT', '/animation/snake', { steps: 2 }],
      ['PUT', '/animation/snake', { steps: 0 }],
      ['POST', '/leds/', red],
      ['GET', '/leds/5/'],
      ['POST', '/leds/5/', green],
      ['GET', '/lens/'],
      ['GET', '/gc/'],
    ];
    for (const [method, path, body] of requests) {
      const { status, body: answer } = await request(method, path, body);
      const problems = operations.flatMap((operation) => {
        const params = operation.match(method, path);
        if (!params) return [];
        answered.add(operation.id);
        return [operation.validateResponse(status, answer, params)];
      });
      expect(problems, `${method} ${path} ${status} ${JSON.stringify(answer)}`).toEqual([null]);
    }
    expect(operations.map(({ id }) => id).filter(id => !answered.has(id))).toEqual([]);
  });
});
