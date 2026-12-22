/** Runs the animations of led-firmware-backend/animations and keeps the colours of the LEDs. */
import type { Animation as AnimationEnum, RGB } from '../src/types/api';
import { createEffects } from './effects.ts';

export type Animation = `${AnimationEnum}`;

export interface AnimationOptions {
  colour_selectors?: number[];
  palette_selector?: number;
  change_colour?: boolean;
  length?: number;
  steps?: number;
  direction?: string;
  dim_percentage?: number;
  period?: number;
  duration?: number;
  speed?: number;
  density?: number;
}

export interface StripState {
  animation: Animation;
  options: Record<Animation, AnimationOptions>;
  /** Returns the colour the animation has selected at this index, negative ones count from the end. */
  getColour(animation: Animation, index: number): RGB;
}

const FRAME_MS = 20;
const MAX_TICKS = 5;
const BLACK: RGB = { red: 0, green: 0, blue: 0 };

const modulo = (value: number, divisor: number) => ((value % divisor) + divisor) % divisor;

// Python rounds halves to the even neighbour.
function round(value: number): number {
  const floor = Math.floor(value);
  return value - floor === 0.5 ? floor + (floor % 2) : Math.round(value);
}

/** Changes the brightness like the conversion to HSV and back in the firmware. */
function withBrightness({ red, green, blue }: RGB, brightness: number): RGB {
  const highest = Math.max(red, green, blue);
  if (highest === 0) return BLACK;
  const scale = (channel: number) => round((channel / highest) * brightness * 255);
  return { red: scale(red), green: scale(green), blue: scale(blue) };
}

function colourWheel(position: number): RGB {
  if (position < 85) return { red: 255 - position * 3, green: position * 3, blue: 0 };
  if (position < 170) return { red: 0, green: 255 - (position - 85) * 3, blue: (position - 85) * 3 };
  return { red: (position - 170) * 3, green: 0, blue: 255 - (position - 170) * 3 };
}

export function createStrip(amount: number, state: StripState, random: () => number = Math.random) {
  /** Red, green and blue of each LED. */
  const pixels = new Uint8Array(amount * 3);
  const colourIndex = { snake: 0, breath: 0 };
  const effects = createEffects(pixels, state, random);
  let previous: number | null = null;

  function set(led: number, { red, green, blue }: RGB) {
    pixels.set([red, green, blue], led * 3);
  }

  function fill(colour: RGB) {
    for (let led = 0; led < amount; led += 1) set(led, colour);
  }

  let position = -1;
  function snake(ticks: number) {
    const {
      length = 1, steps = 1, direction, change_colour: changeColour, colour_selectors: selectors = [],
    } = state.options.snake;
    const step = direction === 'up' ? 1 : -1;
    for (let moved = 0; moved < Math.min(steps * ticks, amount); moved += 1) {
      const next = position + step;
      position = modulo(next, amount);
      if (next !== position && changeColour) colourIndex.snake = (colourIndex.snake + 1) % selectors.length;
      set(modulo(position - step * length, amount), BLACK);
      set(position, state.getColour('snake', colourIndex.snake));
    }
  }

  let brightness: number | null = null;
  let rising = true;
  function breath(ticks: number) {
    const {
      dim_percentage: dim = 0, change_colour: changeColour, colour_selectors: selectors = [],
    } = state.options.breath;
    const colour = state.getColour('breath', colourIndex.breath);
    const highest = Math.max(colour.red, colour.green, colour.blue) / 255;
    if (changeColour) colourIndex.breath = ((colourIndex.breath + 1) % selectors.length) - 1;

    let shown = highest;
    if (rising) {
      brightness = (brightness ?? 0) + dim * ticks;
      if (brightness >= highest) {
        brightness = null;
        rising = false;
      } else {
        shown = brightness;
      }
    } else {
      brightness = (brightness ?? highest) - dim * ticks;
      if (brightness <= 0) {
        shown = 0;
        brightness = null;
        rising = true;
        if (changeColour) colourIndex.breath += 1;
      } else {
        shown = brightness;
      }
    }
    fill(withBrightness(colour, shown));
  }

  let rainbowTime = 0;
  let rainbowUpdate = 0;
  function rainbow(now: number) {
    const period = (state.options.rainbow.period ?? 1) * 1000;
    rainbowTime = (rainbowTime + now - rainbowUpdate) % period;
    rainbowUpdate = now;
    const offset = Math.floor((rainbowTime / period) * 256);
    for (let led = 0; led < amount; led += 1) {
      // The firmware does not remap the channels here, so red and green are swapped on the strip.
      const { red, green, blue } = colourWheel((led + offset) % 255);
      set(led, { red: green, green: red, blue });
    }
  }

  function draw(ticks: number, now: number) {
    switch (state.animation) {
      case 'snake': snake(ticks); break;
      case 'breath': breath(ticks); break;
      case 'rainbow': rainbow(now); break;
      case 'normal': fill(state.getColour('normal', 0)); break;
      case 'off': fill(BLACK); break;
      case 'hourglass':
      case 'fireworks':
      case 'dripdrop':
      case 'sparkler':
      case 'pinball': effects.draw(state.animation, (ticks * FRAME_MS) / 1000, now / 1000); break;
      default: // manual keeps the LEDs as they are
    }
  }

  return {
    pixels,
    set,
    fill,
    get: (led: number): RGB => ({ red: pixels[led * 3], green: pixels[led * 3 + 1], blue: pixels[led * 3 + 2] }),
    /** Has to be called after an animation was selected. */
    start: effects.start,
    /** Seconds left of the hourglass. */
    remaining: effects.remaining,
    /** Has to be called after the selected colours of an animation changed. */
    restartColours(animation: Animation) {
      if (animation === 'snake' || animation === 'breath') colourIndex[animation] = 0;
    },
    /** Draws the frames which are due at this time in milliseconds. */
    advance(now: number) {
      let ticks = Math.floor((now - (previous ?? now)) / FRAME_MS);
      previous = (previous ?? now) + ticks * FRAME_MS;
      if (ticks > MAX_TICKS) {
        ticks = MAX_TICKS;
        previous = now;
      }
      draw(ticks, now);
    },
  };
}
