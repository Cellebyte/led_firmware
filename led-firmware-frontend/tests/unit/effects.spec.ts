import { beforeEach, describe, expect, it } from 'vitest';
import { createMockBackend } from '../../mock/backend';

const colours = { 1: { red: 200, green: 0, blue: 0 }, 2: { red: 0, green: 200, blue: 0 } };

/** Repeatable random numbers. */
function createRandom(seed = 1) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

describe('effects of the mock', () => {
  let backend: ReturnType<typeof createMockBackend>;
  let now: number;

  beforeEach(() => {
    backend = createMockBackend({ 1: { ...colours } }, undefined, createRandom());
    now = 5000;
    backend.advance(now);
  });

  const put = (path: string, body: object) => backend.handle('PUT', `/api/v1/animation/${path}`, JSON.stringify(body));
  const remaining = () => (backend.handle('GET', '/api/v1/animation/hourglass').body as { remaining: number }).remaining;
  const isLit = (led: number) => backend.pixels.subarray(led * 3, led * 3 + 3).some(channel => channel > 0);
  const lit = (from = 0, to = 432) => Array.from({ length: to - from }, (_, index) => from + index).filter(isLit);

  function run(seconds: number, eachFrame?: () => void) {
    for (let frame = 0; frame < Math.round(seconds * 50); frame += 1) {
      now += 20;
      backend.advance(now);
      eachFrame?.();
    }
  }

  describe('hourglass', () => {
    beforeEach(() => {
      put('hourglass', { duration: 100 });
      put('', { animation: 'hourglass' });
      run(0.02);
    });

    it('moves the sand from the upper to the lower half in the given time', () => {
      expect([lit(0, 216).length, lit(216).length, remaining()]).toEqual([0, 216, 100]);
      run(50);
      expect(remaining()).toBe(50);
      expect(lit(0, 216).length).toBeGreaterThan(100);
      expect(lit(216).length).toBeGreaterThan(100);
      expect(lit()).toHaveLength(216);
      run(49.9);
      expect(remaining()).toBe(1);
      expect([isLit(214), isLit(215), isLit(216)]).toEqual([true, false, true]);
    });

    it('blinks when the time is up and stays full', () => {
      run(100);
      const amounts = new Set<number>();
      run(5, () => amounts.add(lit().length));
      expect([...amounts].sort((a, b) => a - b)).toEqual([0, 216]);
      run(10, () => expect(lit(0, 216)).toHaveLength(216));
      expect(remaining()).toBe(0);
    });

    it('stays exact if frames are late', () => {
      now += 60000;
      backend.advance(now);
      expect(remaining()).toBe(40);
    });

    it('starts over when it is selected or its duration changes, but not for other options', () => {
      run(30);
      put('hourglass', { colour_selectors: [2, 1], direction: 'up' });
      run(0.02);
      expect(remaining()).toBe(70);
      expect(isLit(431)).toBe(true);
      put('', { animation: 'hourglass' });
      expect(remaining()).toBe(100);
      run(30);
      put('hourglass', { duration: 20 });
      run(5.02);
      expect(remaining()).toBe(15);
    });

    it('does not accept the time left as an option', () => {
      expect(put('hourglass', { remaining: 5 }).status).toBe(400);
      expect(put('hourglass', { duration: 0 }).status).toBe(400);
    });
  });

  function play(effect: string, options: object = {}) {
    put('', { animation: 'off' });
    put('particles', { effect, ...options });
    put('', { animation: 'particles' });
  }

  it('launches fireworks from the ground which spread out when they explode', () => {
    play('fireworks', { density: 60 });
    run(0.1);
    expect(Math.max(...lit())).toBeLessThan(100);
    let widest = 0;
    run(10, () => { widest = Math.max(widest, lit().length); });
    expect(widest).toBeGreaterThan(20);
    play('fireworks', { direction: 'down' });
    run(0.1);
    expect(Math.min(...lit())).toBeGreaterThan(331);
  });

  it('lets drops fall from the top to the ground', () => {
    play('dripdrop');
    run(1);
    expect(lit()).toEqual([431]);
    let lowest = 431;
    run(5, () => { lowest = Math.min(lowest, ...lit()); });
    expect(lowest).toBe(0);
  });

  it('moves the sparkler from one end to the other', () => {
    play('sparkler', { speed: 100 });
    const seen = new Set<number>();
    run(4, () => lit().forEach(led => seen.add(led)));
    expect(seen.has(0) && seen.has(431)).toBe(true);
  });

  it('bounces the balls between both ends and lets them come to rest', () => {
    play('pinball', { density: 1, speed: 100 });
    const highest: number[] = [];
    run(20, () => highest.push(Math.max(0, ...lit())));
    expect(Math.max(...highest)).toBeGreaterThan(250);
    const bounces = highest.filter((height, frame) => height < 5 && highest[frame - 1] >= 5).length;
    expect(bounces).toBeGreaterThan(5);
    expect(highest.slice(-500).some(height => height > 200)).toBe(true);
  });

  it('shows at most ten balls', () => {
    play('pinball', { density: 100, speed: 100, colour_selectors: [1, 2] });
    let most = 0;
    run(20, () => { most = Math.max(most, lit().length); });
    expect(most).toBeGreaterThan(10);
    expect(most).toBeLessThanOrEqual(10 * 4);
  });

  it('starts from scratch when the effect is switched', () => {
    play('pinball', { density: 100 });
    run(5);
    put('particles', { effect: 'dripdrop' });
    run(0.1);
    expect(lit()).toEqual([431]);
    expect(put('particles', { effect: 'unknown' }).status).toBe(400);
  });

  it.each(['fireworks', 'dripdrop', 'sparkler', 'pinball'])('shows only the selected colours and enough light for %s', (effect) => {
    play(effect, { colour_selectors: [2], density: 100, speed: 1 });
    let frames = 0;
    run(20, () => {
      if (lit().length > 0) frames += 1;
      expect(lit().every(led => backend.pixels[led * 3] === 0 && backend.pixels[led * 3 + 2] === 0)).toBe(true);
    });
    expect(frames).toBeGreaterThan(900);
  });
});
