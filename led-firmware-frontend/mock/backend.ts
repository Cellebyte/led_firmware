/**
 * In-memory stand-in for led-firmware-backend. State is lost on restart.
 *
 * Routes and types come from openapi.yaml, see contract.ts. The handlers only add the state and the
 * limits of the firmware which are not described there. Operations without a handler are answered
 * with an example. The LEDs are simulated in strip.ts.
 */
import type { AnimationObject, ColourPalette, RGB } from '../src/types/api';
import {
  createContract, readSpec, type Params, type Spec,
} from './contract.ts';
import { createStrip, type Animation, type AnimationOptions, type StripState } from './strip.ts';

export const API_PREFIX = '/api/v1';

const LEDS = 432;
const SLOTS = 7;
const MAX_BODY_SIZE = 512;
const BLACK: RGB = { red: 0, green: 0, blue: 0 };

export interface MockResponse {
  status: number;
  body: object;
}

type Handler = (request: { params: Params, body: unknown }) => MockResponse;

class RequestError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const ok = (body: object): MockResponse => ({ status: 200, body });
const created = (body: object): MockResponse => ({ status: 201, body });
const failed = (status: number, error: string): MockResponse => ({ status, body: { error, code: status } });

const rgb = (red: number, green: number, blue: number): RGB => ({ red, green, blue });

// The firmware only fills slot 1 of each palette, more colours make the UI easier to try out.
const demoPalettes = (): Record<number, ColourPalette> => ({
  1: { 1: rgb(128, 0, 128), 2: rgb(255, 90, 23), 3: rgb(0, 160, 255) },
  2: { 1: rgb(255, 0, 0), 2: rgb(0, 255, 0), 3: rgb(0, 0, 255), 4: rgb(255, 255, 0) },
  3: { 1: rgb(135, 206, 235), 2: rgb(173, 216, 230) },
  4: { 1: rgb(128, 0, 128) },
});

function assertRange(name: string, value: unknown, min: number, max: number) {
  if (Number(value) < min || Number(value) > max) {
    throw new RequestError(`${name} \`${value}\` not in ${min} - ${max}`);
  }
}

export function createMockBackend(
  palettes: Record<number, ColourPalette> = demoPalettes(),
  spec: Spec = readSpec(),
  random: () => number = Math.random,
) {
  const operations = createContract(spec);
  const paletteIds = Object.keys(palettes).map(Number);
  const effectOptions = () => ({ colour_selectors: [1], palette_selector: 1 });
  const colourOptions = () => ({ ...effectOptions(), change_colour: false });
  const options: Record<Animation, AnimationOptions> = {
    normal: colourOptions(),
    snake: { length: 30, steps: 1, direction: 'up', ...colourOptions() },
    breath: { dim_percentage: 0.01, ...colourOptions() },
    rainbow: { period: 5 },
    hourglass: { duration: 300, direction: 'down', ...effectOptions() },
    fireworks: { speed: 50, density: 50, direction: 'up', ...effectOptions() },
    dripdrop: { speed: 50, density: 50, direction: 'down', ...effectOptions() },
    sparkler: { speed: 50, density: 50, ...effectOptions() },
    pinball: { speed: 50, density: 50, direction: 'up', ...effectOptions() },
    off: {},
    manual: {},
  };
  const state: StripState = {
    animation: 'normal',
    options,
    getColour(name, index) {
      const { palette_selector: palette = 1, colour_selectors: selectors = [] } = options[name];
      return palettes[palette][selectors.at(index) ?? 0] ?? BLACK;
    },
  };
  const strip = createStrip(LEDS, state, random);

  function describe(name: Animation) {
    if (name === 'hourglass') return { ...options[name], remaining: strip.remaining() };
    return 'change_colour' in options[name]
      ? { ...options[name], current_colour: state.getColour(name, 0) }
      : options[name];
  }

  const limits: Record<string, (value: unknown, name: Animation) => void> = {
    length: value => assertRange('Snake length', value, 1, LEDS - 1),
    steps: value => assertRange('Snake steps', value, 1, LEDS - 1),
    palette_selector: value => assertRange('ColourPalettes Key', value, 1, paletteIds.length),
    colour_selectors: (value, name) => {
      const slots = value as number[];
      assertRange('colour_selectors', slots.length, 1, name === 'normal' ? 1 : 16);
      slots.forEach(slot => assertRange('ColourPalette Key', slot, 1, SLOTS));
    },
  };

  function getPalette(params: Params): ColourPalette {
    const palette = palettes[params.pallette_id as number];
    if (!palette) throw new RequestError('Palette unavailable!', 404);
    return palette;
  }

  function getSlot(params: Params) {
    const palette = getPalette(params);
    assertRange('ColourPalette Key', params.colour_id, 1, SLOTS);
    return { palette, slot: params.colour_id };
  }

  function getColour(params: Params) {
    const { palette, slot } = getSlot(params);
    if (!palette[slot]) throw new RequestError('Colour unavailable!', 404);
    return { palette, slot, colour: palette[slot] };
  }

  function getLed(params: Params): number {
    if (Number(params.led_id) >= LEDS) throw new RequestError('LED unavailable!', 404);
    return Number(params.led_id);
  }

  function enterManualAnimation() {
    if (state.animation === 'manual') return;
    state.animation = 'manual';
    strip.fill(BLACK);
  }

  const handlers: Record<string, Handler> = {
    'GET /palettes/': () => ok({ colour_palettes: paletteIds, amount: paletteIds.length, slots: SLOTS }),
    'GET /palettes/{pallette_id}/': ({ params }) => ok(getPalette(params)),
    'GET /palettes/{pallette_id}/colours/': ({ params }) => ok(getPalette(params)),
    'POST /palettes/{pallette_id}/colours/': ({ params, body }) => {
      const palette = getPalette(params);
      const free = Array.from({ length: SLOTS }, (_, index) => index + 1).find(slot => !palette[slot]);
      if (!free) throw new RequestError('The colour Store is full please define a slot to overwrite');
      palette[free] = body as RGB;
      return created({ [free]: palette[free] });
    },
    'DELETE /palettes/{pallette_id}/colours/': ({ params }) => {
      const palette = getPalette(params);
      const deleted = { ...palette };
      Object.keys(palette).forEach(slot => delete palette[slot]);
      return ok(deleted);
    },
    'GET /palettes/{pallette_id}/colours/{colour_id}/': ({ params }) => ok(getColour(params).colour),
    'POST /palettes/{pallette_id}/colours/{colour_id}/': ({ params, body }) => {
      const { palette, slot } = getSlot(params);
      palette[slot] = body as RGB;
      return created(palette[slot]);
    },
    'DELETE /palettes/{pallette_id}/colours/{colour_id}/': ({ params }) => {
      const { palette, slot, colour } = getColour(params);
      delete palette[slot];
      return ok(colour);
    },
    'POST /leds/': ({ body }) => {
      enterManualAnimation();
      strip.fill(body as RGB);
      return created(body as RGB);
    },
    'GET /leds/{led_id}/': ({ params }) => ok(strip.get(getLed(params))),
    'POST /leds/{led_id}/': ({ params, body }) => {
      const led = getLed(params);
      enterManualAnimation();
      strip.set(led, body as RGB);
      return created(body as RGB);
    },
    'GET /lens/': () => ok({ first: 0, last: LEDS - 1 }),
    'GET /gc/': () => ok({}),
    'GET /animation/': () => ok({ animation: state.animation }),
    'PUT /animation/': ({ body }) => {
      state.animation = (body as AnimationObject).animation;
      strip.start();
      return created({ animation: state.animation });
    },
    'GET /animation/{animation}': ({ params }) => ok(describe(params.animation as Animation)),
    'PUT /animation/{animation}': ({ params, body }) => {
      const name = params.animation as Animation;
      const current: Record<string, unknown> = { ...options[name] };
      const changes = Object.entries(body as AnimationOptions).filter(([key, value]) => (
        key in current && JSON.stringify(value) !== JSON.stringify(current[key])
      ));
      if (changes.length === 0) throw new RequestError('Nothing useful provided for update!');
      changes.forEach(([key, value]) => limits[key]?.(value, name));
      const changed = Object.fromEntries(changes);
      Object.assign(options[name], changed);
      if (changed.duration && state.animation === name) strip.start();
      if (changed.colour_selectors || changed.change_colour === false) strip.restartColours(name);
      return ok(describe(name));
    },
  };

  const outdated = Object.keys(handlers).filter(id => !operations.some(operation => operation.id === id));
  if (outdated.length > 0) throw new Error(`Not in openapi.yaml: ${outdated.join(', ')}`);

  function parseBody(text: string): unknown {
    if (!text) throw new RequestError('Body needs to be provided!');
    try {
      return JSON.parse(text);
    } catch {
      throw new RequestError('syntax error in JSON');
    }
  }

  function route(method: string, path: string, text: string): MockResponse {
    for (const operation of operations) {
      const params = operation.match(method, path);
      if (params) {
        const body = operation.hasBody ? parseBody(text) : undefined;
        const problem = operation.hasBody ? operation.validateBody(body, params) : null;
        if (problem) throw new RequestError(problem);
        const response = handlers[operation.id]?.({ params, body }) ?? operation.example(params);
        const mismatch = operation.validateResponse(response.status, response.body, params);
        if (mismatch) return failed(500, `The mock of ${operation.id} does not match openapi.yaml: ${mismatch}`);
        return response;
      }
    }
    return failed(501, `METHOD ${method} :: PATH ${API_PREFIX}${path} unsupported!`);
  }

  return {
    pixels: strip.pixels,
    advance: strip.advance,
    /** Operations which are answered with an example. */
    examples: operations.map(({ id }) => id).filter(id => !(id in handlers)),
    handle(method: string, path: string, body = ''): MockResponse {
      if (new TextEncoder().encode(body).length > MAX_BODY_SIZE) return failed(413, 'Payload Too Large');
      try {
        // The state must not change through references held by the caller.
        return structuredClone(route(method, path.slice(API_PREFIX.length), body));
      } catch (error) {
        if (error instanceof RequestError) return failed(error.status, error.message);
        throw error;
      }
    },
  };
}
