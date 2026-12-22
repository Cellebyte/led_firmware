import { beforeEach, describe, expect, it } from 'vitest';
import { createMockBackend } from '../../mock/backend';
import { readSpec } from '../../mock/contract';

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

  it('validates requests with openapi.yaml', () => {
    expect(request('PUT', '/animation/rainbow', { period: 0 })).toEqual({
      status: 400, body: { error: 'period must be >= 1', code: 400 },
    });
    expect(request('PUT', '/animation/snake', { length: 'long' }).status).toBe(400);
    expect(request('PUT', '/animation/', { animation: 'disco' }).status).toBe(400);
    expect(request('GET', '/animation/disco').status).toBe(501);
    expect(request('PUT', '/animation/breath', { dim_percentage: 0.5 }).status).toBe(200);
  });

  it('answers new operations of openapi.yaml with an example', () => {
    const spec = readSpec();
    spec.paths['/brightness/{led_id}'] = {
      get: {
        parameters: [{ name: 'led_id', in: 'path', schema: { type: 'integer' } }],
        responses: { 200: { content: { 'application/json': { schema: { $ref: '#/components/schemas/LenObject' } } } } },
      },
    };
    const backend = createMockBackend(undefined, spec);
    expect(backend.examples).toEqual(['GET /brightness/{led_id}']);
    expect(backend.handle('GET', '/api/v1/brightness/3')).toEqual({ status: 200, body: { first: 0, last: 0 } });
  });

  it('reports answers which no longer match openapi.yaml', () => {
    const spec = readSpec();
    spec.components.schemas.LenObject.properties!.last = { type: 'string' };
    expect(createMockBackend(undefined, spec).handle('GET', '/api/v1/lens/')).toMatchObject({
      status: 500, body: { error: expect.stringContaining('last must be string') },
    });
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
