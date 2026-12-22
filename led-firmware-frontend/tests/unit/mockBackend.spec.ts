import { beforeEach, describe, expect, it } from 'vitest';
import { createMockBackend } from '../../mock/backend';

const white = { red: 255, green: 255, blue: 255 };

describe('mock backend', () => {
  let request: (method: string, path: string, body?: object) => { status: number; body: object };

  beforeEach(() => {
    const backend = createMockBackend({ 1: { 1: white }, 2: { 1: white } });
    request = (method, path, body) => backend.handle(method, `/api/v1${path}`, body && JSON.stringify(body));
  });

  it('fills the first free slot and rejects new colours once the palette is full', () => {
    request('POST', '/palettes/1/colours/', white);
    request('DELETE', '/palettes/1/colours/1/');
    expect(request('GET', '/palettes/1/colours/1/').status).toBe(404);
    expect(request('POST', '/palettes/1/colours/', white)).toEqual({ status: 201, body: { 1: white } });
    for (let slot = 3; slot <= 7; slot += 1) request('POST', '/palettes/1/colours/', white);
    expect(request('POST', '/palettes/1/colours/', white).status).toBe(400);
    expect(request('GET', '/palettes/2/').body).toEqual({ 1: white });
  });

  it('rejects out of range colours, slots and palettes', () => {
    expect(request('POST', '/palettes/1/colours/1/', { ...white, red: 256 }).status).toBe(400);
    expect(request('POST', '/palettes/1/colours/8/', white).status).toBe(400);
    expect(request('GET', '/palettes/3/').status).toBe(404);
  });

  it('only updates animation options which are valid and changed', () => {
    expect(request('PUT', '/animation/snake', { steps: 2 })).toMatchObject({ status: 200, body: { steps: 2 } });
    expect(request('PUT', '/animation/snake', { steps: 2 }).status).toBe(400);
    expect(request('PUT', '/animation/snake', { steps: 3, direction: 'left' }).status).toBe(400);
    expect(request('GET', '/animation/snake').body).toMatchObject({ steps: 2, direction: 'up' });
  });

  it('switches to the manual animation when leds are set', () => {
    request('PUT', '/animation/', { animation: 'normal' });
    request('POST', '/leds/5/', { red: 1, green: 2, blue: 3 });
    expect(request('GET', '/animation/').body).toEqual({ animation: 'manual' });
    expect(request('GET', '/leds/5/').body).toEqual({ red: 1, green: 2, blue: 3 });
    expect(request('GET', '/leds/6/').body).toEqual({ red: 0, green: 0, blue: 0 });
    expect(request('GET', '/leds/432/').status).toBe(404);
  });
});
