import {
  afterEach, beforeEach, describe, expect, it,
} from 'vitest';
import { API_PREFIX, startFirmware, type Firmware } from '../../mock/firmware';

const colours = { 1: { red: 200, green: 0, blue: 0 }, 2: { red: 0, green: 200, blue: 0 } };

describe('particle effects', () => {
  let firmware: Firmware;

  beforeEach(async () => {
    firmware = await startFirmware({ palettes: { 1: colours }, manualClock: true });
    await firmware.advance(100);
  });

  afterEach(() => firmware.stop());

  const lit = () => Array.from({ length: 416 }, (_, led) => led)
    .filter(led => firmware.pixels.subarray(led * 3, led * 3 + 3).some(channel => channel > 0));

  async function run(seconds: number, eachFrame?: () => void) {
    for (let frame = 0; frame < Math.round(seconds * 50); frame += 1) {
      await firmware.advance(20);
      eachFrame?.();
    }
  }

  async function put(path: string, body: object) {
    const response = firmware.request('PUT', `${API_PREFIX}/animation/${path}`, JSON.stringify(body));
    await run(0.02);
    return response;
  }

  async function play(effect: string, options: object = {}) {
    await put('', { animation: 'off' });
    await put('particles', { effect, ...options });
    await put('', { animation: 'particles' });
  }

  it('launches fireworks from the ground which spread out when they explode', async () => {
    await play('fireworks', { density: 60 });
    await run(0.1);
    expect(Math.max(...lit())).toBeLessThan(100);
    let widest = 0;
    await run(10, () => { widest = Math.max(widest, lit().length); });
    expect(widest).toBeGreaterThan(20);
    await play('fireworks', { direction: 'down' });
    await run(0.1);
    expect(Math.min(...lit())).toBeGreaterThan(315);
  });

  it('lets drops fall from the top to the ground', async () => {
    await play('dripdrop');
    await run(1);
    expect(lit()).toEqual([415]);
    let lowest = 415;
    await run(5, () => { lowest = Math.min(lowest, ...lit()); });
    expect(lowest).toBe(0);
  });

  it('moves the sparkler from one end to the other', async () => {
    await play('sparkler', { speed: 100 });
    const seen = new Set<number>();
    await run(4, () => lit().forEach(led => seen.add(led)));
    expect(seen.has(0) && seen.has(415)).toBe(true);
  });

  it('bounces the balls between both ends and lets them come to rest', async () => {
    await play('pinball', { density: 1, speed: 100 });
    const highest: number[] = [];
    await run(20, () => highest.push(Math.max(0, ...lit())));
    expect(Math.max(...highest)).toBeGreaterThan(250);
    const bounces = highest.filter((height, frame) => height < 5 && highest[frame - 1] >= 5).length;
    expect(bounces).toBeGreaterThan(5);
    expect(highest.slice(-500).some(height => height > 200)).toBe(true);
  });

  it('shows at most ten balls', async () => {
    await play('pinball', { density: 100, speed: 100, colour_selectors: [1, 2] });
    let most = 0;
    await run(20, () => { most = Math.max(most, lit().length); });
    expect(most).toBeGreaterThan(10);
    expect(most).toBeLessThanOrEqual(10 * 4);
  });

  it('starts from scratch when the effect is switched', async () => {
    await play('pinball', { density: 100 });
    await run(5);
    await put('particles', { effect: 'dripdrop' });
    await run(0.1);
    expect(lit()).toEqual([415]);
    expect((await put('particles', { effect: 'unknown' })).status).toBe(400);
  });

  it.each(['fireworks', 'dripdrop', 'sparkler', 'pinball'])('shows only the selected colours and enough light for %s', async (effect) => {
    await play(effect, { colour_selectors: [2], density: 100, speed: 1 });
    let frames = 0;
    await run(20, () => {
      if (lit().length > 0) frames += 1;
      expect(lit().every(led => firmware.pixels[led * 3] === 0 && firmware.pixels[led * 3 + 2] === 0)).toBe(true);
    });
    expect(frames).toBeGreaterThan(900);
  });
});
