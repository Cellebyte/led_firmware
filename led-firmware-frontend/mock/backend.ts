/**
 * In-memory stand-in for led-firmware-backend. State is lost on restart.
 *
 * Routes, defaults, limits and status codes follow the firmware.
 */
import type { Animation, ColourPalette, RGB } from '../src/types/api';

export const API_PREFIX = '/api/v1';

const LEDS = 432;
const SLOTS = 7;
const MAX_BODY_SIZE = 512;
const MIN_DIM = 0.001;
const ANIMATIONS = ['snake', 'normal', 'breath', 'rainbow', 'off', 'manual'];
const BLACK: RGB = { red: 0, green: 0, blue: 0 };

type AnimationName = `${Animation}`;
type Json = Record<string, unknown>;

export interface MockResponse {
  status: number;
  body: object;
}

class BadRequest extends Error {}

const rgb = (red: number, green: number, blue: number): RGB => ({ red, green, blue });

// The firmware only fills slot 1 of each palette, more colours make the UI easier to try out.
const demoPalettes = (): Record<number, ColourPalette> => ({
  1: { 1: rgb(128, 0, 128), 2: rgb(255, 90, 23), 3: rgb(0, 160, 255) },
  2: { 1: rgb(255, 0, 0), 2: rgb(0, 255, 0), 3: rgb(0, 0, 255), 4: rgb(255, 255, 0) },
  3: { 1: rgb(135, 206, 235), 2: rgb(173, 216, 230) },
  4: { 1: rgb(128, 0, 128) },
});

function integer(name: string, value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new BadRequest(`${name} \`${value}\` not in ${min} - ${max}`);
  }
  return value;
}

function parseBody(body: string): Json {
  if (!body) throw new BadRequest('Body needs to be provided!');
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    throw new BadRequest('syntax error in JSON');
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new BadRequest('Body needs to be an object!');
  }
  return data as Json;
}

function parseRgb(body: string): RGB {
  const data = parseBody(body);
  return rgb(
    integer('RGB red', data.red, 0, 255),
    integer('RGB green', data.green, 0, 255),
    integer('RGB blue', data.blue, 0, 255),
  );
}

export function createMockBackend(palettes: Record<number, ColourPalette> = demoPalettes()) {
  const paletteIds = Object.keys(palettes).map(Number);
  const colourDefaults = () => ({ colour_selectors: [1], palette_selector: 1, change_colour: false });
  const options: Record<AnimationName, Json> = {
    normal: colourDefaults(),
    snake: { length: 30, steps: 1, direction: 'up', ...colourDefaults() },
    breath: { dim_percentage: 0.01, ...colourDefaults() },
    rainbow: { period: 5 },
    off: {},
    manual: {},
  };
  let animation: AnimationName = 'off';
  let leds: RGB[] = Array(LEDS).fill(BLACK);

  function currentColour(name: AnimationName): RGB {
    const { palette_selector: palette, colour_selectors: selectors } = options[name];
    return palettes[palette as number][(selectors as number[])[0]] ?? BLACK;
  }

  function describe(name: AnimationName): Json {
    return 'palette_selector' in options[name]
      ? { ...options[name], current_colour: currentColour(name) }
      : options[name];
  }

  const validators: Record<string, (value: unknown, name: AnimationName) => unknown> = {
    length: value => integer('Snake length', Number(value), 1, LEDS - 1),
    steps: value => integer('Snake steps', Number(value), 1, LEDS - 1),
    period: value => integer('Rainbow period', value, 1, Number.MAX_SAFE_INTEGER),
    palette_selector: value => integer('ColourPalettes Key', Number(value), 1, paletteIds.length),
    change_colour: value => Boolean(value),
    direction: (value) => {
      if (value !== 'up' && value !== 'down') {
        throw new BadRequest(`Direction direction \`${value}\` not in [up, down]`);
      }
      return value;
    },
    dim_percentage: (value) => {
      if (typeof value !== 'number' || value < MIN_DIM || value > 1) {
        throw new BadRequest(`Breath dim_percentage \`${value}\` not in ${MIN_DIM} - 1`);
      }
      return value;
    },
    colour_selectors: (value, name) => {
      if (!Array.isArray(value)) throw new BadRequest('colour_selectors should be a list[int]');
      integer('colour_selectors', value.length, 1, name === 'normal' ? 1 : 16);
      return value.map(slot => integer('ColourPalette Key', slot, 1, SLOTS));
    },
  };

  function updateOptions(name: AnimationName, data: Json): MockResponse {
    const current = options[name];
    const changes = Object.entries(data)
      .filter(([key, value]) => key in current && JSON.stringify(value) !== JSON.stringify(current[key]))
      .map(([key, value]) => [key, validators[key](value, name)]);
    if (changes.length === 0) throw new BadRequest('Nothing useful provided for update!');
    Object.assign(current, Object.fromEntries(changes));
    return { status: 200, body: describe(name) };
  }

  function handleAnimation(method: string, name: string | undefined, body: string): MockResponse | null {
    if (name === undefined) {
      if (method === 'GET') return { status: 200, body: { animation } };
      if (method === 'PUT') {
        const requested = parseBody(body).animation;
        if (!ANIMATIONS.includes(requested as string)) {
          throw new BadRequest(`Animation animation \`${requested}\` not in [${ANIMATIONS.join(', ')}]`);
        }
        animation = requested as AnimationName;
        return { status: 201, body: { animation } };
      }
      return null;
    }
    if (!ANIMATIONS.includes(name)) return null;
    if (method === 'GET') return { status: 200, body: describe(name as AnimationName) };
    if (method === 'PUT') return updateOptions(name as AnimationName, parseBody(body));
    return null;
  }

  function handleColours(method: string, palette: ColourPalette, slot: number | undefined, body: string): MockResponse | null {
    if (slot === undefined) {
      if (method === 'GET') return { status: 200, body: palette };
      if (method === 'POST') {
        const colour = parseRgb(body);
        const free = Array.from({ length: SLOTS }, (_, index) => index + 1).find(key => !palette[key]);
        if (!free) throw new BadRequest('The colour Store is full please define a slot to overwrite');
        palette[free] = colour;
        return { status: 201, body: { [free]: colour } };
      }
      if (method === 'DELETE') {
        const deleted = { ...palette };
        Object.keys(palette).forEach(key => delete palette[key]);
        return { status: 200, body: deleted };
      }
      return null;
    }
    integer('ColourPalette Key', slot, 1, SLOTS);
    if (method === 'POST') {
      palette[slot] = parseRgb(body);
      return { status: 201, body: palette[slot] };
    }
    const colour = palette[slot];
    if (method !== 'GET' && method !== 'DELETE') return null;
    if (!colour) return { status: 404, body: { error: 'Colour unavailable!', code: 404 } };
    if (method === 'DELETE') {
      delete palette[slot];
    }
    return { status: 200, body: colour };
  }

  function handlePalettes(method: string, id: string | undefined, colours: boolean, slot: string | undefined, body: string) {
    if (id === undefined) {
      return method === 'GET'
        ? { status: 200, body: { colour_palettes: paletteIds, amount: paletteIds.length, slots: SLOTS } }
        : null;
    }
    const palette = palettes[Number(id)];
    if (!palette) return { status: 404, body: { error: 'Palette unavailable!', code: 404 } };
    if (colours) return handleColours(method, palette, slot === undefined ? undefined : Number(slot), body);
    return method === 'GET' ? { status: 200, body: palette } : null;
  }

  function handleLeds(method: string, id: string | undefined, body: string): MockResponse | null {
    const led = id === undefined ? undefined : Number(id);
    if (led !== undefined && led >= LEDS) {
      return { status: 404, body: { error: 'LED unavailable!', code: 404 } };
    }
    if (method === 'GET') {
      if (led === undefined) return { status: 501, body: { error: 'All not supported.', code: 501 } };
      if (animation === 'normal') return { status: 200, body: currentColour('normal') };
      return { status: 200, body: animation === 'manual' ? leds[led] : BLACK };
    }
    if (method === 'POST') {
      const colour = parseRgb(body);
      if (animation !== 'manual') {
        animation = 'manual';
        leds = Array(LEDS).fill(BLACK);
      }
      if (led === undefined) leds = Array(LEDS).fill(colour);
      else leds[led] = colour;
      return { status: 201, body: colour };
    }
    return null;
  }

  function route(method: string, path: string, body: string): MockResponse | null {
    let match = path.match(/^\/animation(?:\/([a-z]+))?\/?$/);
    if (match) return handleAnimation(method, match[1], body);
    match = path.match(/^\/palettes(?:\/(\d+)(\/colours(?:\/(\d+))?)?)?\/?$/);
    if (match) return handlePalettes(method, match[1], Boolean(match[2]), match[3], body);
    match = path.match(/^\/leds(?:\/(\d+))?\/?$/);
    if (match) return handleLeds(method, match[1], body);
    if (method === 'GET' && /^\/lens\/?$/.test(path)) return { status: 200, body: { first: 0, last: LEDS - 1 } };
    if (method === 'GET' && /^\/gc\/?$/.test(path)) return { status: 200, body: {} };
    return null;
  }

  return {
    handle(method: string, path: string, body = ''): MockResponse {
      if (new TextEncoder().encode(body).length > MAX_BODY_SIZE) {
        return { status: 413, body: { error: 'Payload Too Large', code: 413 } };
      }
      try {
        const response = route(method, path.slice(API_PREFIX.length), body);
        return response ?? {
          status: 501,
          body: { error: `METHOD ${method} :: PATH ${path} unsupported!`, code: 501 },
        };
      } catch (error) {
        if (error instanceof BadRequest) return { status: 400, body: { error: error.message, code: 400 } };
        throw error;
      }
    },
  };
}
