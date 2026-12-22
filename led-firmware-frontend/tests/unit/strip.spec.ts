import { beforeEach, describe, expect, it } from 'vitest';
import { createMockBackend } from '../../mock/backend';

const red = { red: 200, green: 0, blue: 0 };
const green = { red: 0, green: 200, blue: 0 };

describe('LED strip of the mock', () => {
  let backend: ReturnType<typeof createMockBackend>;
  let now: number;

  beforeEach(() => {
    backend = createMockBackend({ 1: { 1: red, 2: green } });
    now = 0;
  });

  const put = (path: string, body: object) => backend.handle('PUT', `/api/v1/animation/${path}`, JSON.stringify(body));
  const led = (index: number) => backend.handle('GET', `/api/v1/leds/${index}/`).body;

  function frames(amount: number) {
    for (let frame = 0; frame < amount; frame += 1) {
      backend.advance(now);
      now += 20;
    }
  }

  function lit() {
    return Array.from({ length: 432 }, (_, index) => index)
      .filter(index => backend.pixels.subarray(index * 3, index * 3 + 3).some(channel => channel > 0));
  }

  it('starts with the normal animation and follows changes of its colour', () => {
    frames(1);
    expect(led(431)).toEqual(red);
    backend.handle('POST', '/api/v1/palettes/1/colours/1/', JSON.stringify(green));
    frames(1);
    expect(led(0)).toEqual(green);
  });

  it('moves the snake in both directions and changes its colour at the end of the strip', () => {
    put('', { animation: 'off' });
    frames(1);
    put('', { animation: 'snake' });
    put('snake', { length: 3, change_colour: true, colour_selectors: [1, 2] });
    frames(10);
    expect(lit()).toEqual([7, 8, 9]);
    put('snake', { direction: 'down', steps: 5 });
    frames(2);
    expect(led(0)).toEqual(red);
    frames(1);
    expect(led(427)).toEqual(green);
  });

  it('continues after a pause instead of jumping', () => {
    put('', { animation: 'snake' });
    frames(1);
    now += 60000;
    frames(1);
    put('', { animation: 'manual' });
    expect(led(4)).toEqual(red);
    expect(led(5)).toEqual({ red: 0, green: 0, blue: 0 });
  });

  it('fades between black and the full colour', () => {
    put('', { animation: 'breath' });
    put('breath', { dim_percentage: 0.1 });
    const levels = new Set<number>();
    for (let frame = 0; frame < 40; frame += 1) {
      frames(1);
      levels.add(backend.pixels[0]);
    }
    expect(Math.min(...levels)).toBe(0);
    expect(Math.max(...levels)).toBe(200);
    expect(levels.size).toBeGreaterThan(5);
  });
});
