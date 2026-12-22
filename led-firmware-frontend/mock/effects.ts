/**
 * Effects which led-firmware-backend does not have yet. They only use what a microcontroller can
 * handle: a few particles and one pass over the LEDs per frame.
 *
 * Positions are heights above the ground, the direction decides which end of the strip that is.
 */
import type { RGB } from '../src/types/api';
import type { StripState } from './strip.ts';

export type Effect = 'hourglass' | 'fireworks' | 'dripdrop' | 'sparkler' | 'pinball';

export const MAX_PARTICLES = 30;
const BLINK_SECONDS = 5;
const BALL_SIZE = 3;

interface Particle {
  kind: 'rocket' | 'spark' | 'drop' | 'splash' | 'ball';
  position: number;
  /** LEDs per second. */
  velocity: number;
  gravity: number;
  /** Share of the velocity which is lost per second. */
  drag: number;
  brightness: number;
  /** Brightness which is lost per second. */
  fade: number;
  /** LEDs which glow behind the particle. */
  tail: number;
  colour: RGB;
}

export function createEffects(pixels: Uint8Array, state: StripState, random: () => number) {
  const amount = pixels.length / 3;
  const top = amount - 1;
  let particles: Particle[] = [];
  let mirrored = false;
  let time = 0;
  let startedAt: number | null = null;
  let pause = 0;
  let charge = 0;
  let dropColour: RGB | null = null;
  let emitter = 0;
  let emitterDirection = 1;
  let sparks = 0;

  const between = (low: number, high: number) => low + random() * (high - low);

  function pickColour(effect: Effect): RGB {
    const { colour_selectors: selectors = [] } = state.options[effect];
    return state.getColour(effect, Math.floor(random() * selectors.length));
  }

  /** Adds light to one LED. */
  function light(height: number, { red, green, blue }: RGB, brightness: number) {
    if (height < 0 || height > top) return;
    const index = (mirrored ? top - height : height) * 3;
    pixels[index] = Math.min(255, pixels[index] + red * brightness);
    pixels[index + 1] = Math.min(255, pixels[index + 1] + green * brightness);
    pixels[index + 2] = Math.min(255, pixels[index + 2] + blue * brightness);
  }

  /** Adds light between two LEDs, which makes slow movements smooth. */
  function lightBetween(height: number, colour: RGB, brightness: number) {
    const lower = Math.floor(height);
    light(lower, colour, brightness * (1 - (height - lower)));
    light(lower + 1, colour, brightness * (height - lower));
  }

  function emit(particle: Omit<Particle, 'drag' | 'gravity' | 'fade' | 'tail'> & Partial<Particle>) {
    if (particles.length < MAX_PARTICLES) {
      particles.push({
        drag: 0, gravity: 0, fade: 0, tail: 0, ...particle,
      });
    }
  }

  function moveParticles(seconds: number) {
    for (const particle of particles) {
      particle.velocity += (particle.gravity - particle.velocity * particle.drag) * seconds;
      particle.position += particle.velocity * seconds;
      particle.brightness -= particle.fade * seconds;
    }
    particles = particles.filter(({ brightness }) => brightness > 0);
  }

  function drawParticles() {
    for (const { position, velocity, brightness, tail, colour } of particles) {
      const behind = velocity > 0 ? -1 : 1;
      for (let led = 0; led <= tail; led += 1) {
        lightBetween(position + behind * led, colour, brightness * (1 - led / (tail + 1)) ** 2);
      }
    }
  }

  function fireworks(seconds: number) {
    const { speed = 50, density = 50 } = state.options.fireworks;
    moveParticles(seconds);

    const rocket = particles.find(({ kind }) => kind === 'rocket');
    if (rocket && rocket.velocity <= 0) {
      particles = [];
      const fragments = 10 + Math.round(density / 5);
      for (let fragment = 0; fragment < fragments; fragment += 1) {
        emit({
          kind: 'spark',
          position: rocket.position,
          velocity: (((fragment + 0.5) / fragments) * 2 - 1) * amount * between(0.15, 0.3),
          gravity: rocket.gravity * 0.15,
          drag: 1.2,
          brightness: 1,
          fade: 1 / between(0.8, 1.7),
          tail: 1,
          colour: rocket.colour,
        });
      }
    } else if (particles.length === 0) {
      pause -= seconds;
      if (pause <= 0) {
        pause = 3 * (1 - density / 100);
        const height = top * between(0.5, 0.9);
        const flight = 4 - 3 * (speed / 100);
        const gravity = (-2 * height) / flight ** 2;
        emit({
          kind: 'rocket', position: 0, velocity: -gravity * flight, gravity, brightness: 0.6, tail: 6, colour: pickColour('fireworks'),
        });
      }
    }
    drawParticles();
  }

  function dripdrop(seconds: number) {
    const { speed = 50, density = 50 } = state.options.dripdrop;
    const gravity = (-2 * top) / (3 - 2.3 * (speed / 100)) ** 2;
    moveParticles(seconds);

    const landed = particles.filter(({ position }) => position <= 0);
    particles = particles.filter(({ position }) => position > 0);
    for (const { kind, colour } of landed) {
      for (let splash = 0; kind === 'drop' && splash < 3; splash += 1) {
        emit({
          kind: 'splash', position: 0.1, velocity: amount * between(0.05, 0.15), gravity: gravity / 3, brightness: 0.7, fade: 1, colour,
        });
      }
    }

    // The next drop grows at the top until it is heavy enough to fall.
    dropColour ??= pickColour('dripdrop');
    charge += seconds / (3 - 2.7 * (density / 100));
    if (charge >= 1) {
      emit({
        kind: 'drop', position: top, velocity: 0, gravity, brightness: 1, tail: 4, colour: dropColour,
      });
      charge = 0;
      dropColour = pickColour('dripdrop');
    }
    light(top, dropColour, charge ** 2);
    drawParticles();
  }

  function sparkler(seconds: number) {
    const { speed = 50, density = 50 } = state.options.sparkler;
    moveParticles(seconds);

    emitter += emitterDirection * amount * (0.05 + 0.6 * (speed / 100)) * seconds;
    if (emitter < 0 || emitter > top) {
      emitter = Math.max(0, Math.min(top, emitter));
      emitterDirection = -emitterDirection;
    }
    sparks += (10 + 0.3 * density) * seconds;
    for (; sparks >= 1; sparks -= 1) {
      emit({
        kind: 'spark',
        position: emitter,
        velocity: amount * between(-0.2, 0.2),
        drag: 2,
        brightness: 1,
        fade: 1 / between(0.3, 0.8),
        colour: pickColour('sparkler'),
      });
    }
    lightBetween(emitter, pickColour('sparkler'), between(0.6, 1));
    drawParticles();
  }

  /** Balls of the same mass exchange their velocities when they meet. */
  function collide(lower: Particle, upper: Particle) {
    if (upper.position - lower.position >= BALL_SIZE || lower.velocity <= upper.velocity) return;
    const middle = (lower.position + upper.position) / 2;
    lower.position = middle - BALL_SIZE / 2;
    upper.position = middle + BALL_SIZE / 2;
    const mean = (lower.velocity + upper.velocity) / 2;
    const difference = ((lower.velocity - upper.velocity) / 2) * 0.95;
    lower.velocity = mean - difference;
    upper.velocity = mean + difference;
  }

  function pinball(seconds: number) {
    const { speed = 50, density = 50 } = state.options.pinball;
    const gravity = (-2 * top) / (3 - 2.3 * (speed / 100)) ** 2;
    // Fast balls pass each other within a frame, so their order has to be known before they move.
    particles.sort((a, b) => a.position - b.position);
    moveParticles(seconds);

    const balls = particles.filter(({ fade }) => fade === 0);
    balls.forEach((ball, index) => { if (index > 0) collide(balls[index - 1], ball); });
    for (const ball of balls) {
      ball.gravity = gravity;
      if (ball.position > top) {
        ball.position = top;
        ball.velocity = -Math.abs(ball.velocity) * 0.9;
      } else if (ball.position < 0) {
        ball.position = 0;
        ball.velocity = Math.abs(ball.velocity) * 0.8;
        // A ball which hardly bounces anymore fades and makes room for the next one.
        if (ball.velocity ** 2 < -2 * gravity * BALL_SIZE) Object.assign(ball, { velocity: 0, gravity: 0, fade: 1 });
      }
    }

    pause -= seconds;
    if (pause <= 0 && balls.length < 1 + Math.round(density * 0.09)) {
      pause = 2 - 1.5 * (density / 100);
      emit({
        kind: 'ball', position: 0, velocity: Math.sqrt(-2 * gravity * top * between(0.6, 1.3)), gravity, brightness: 1, tail: BALL_SIZE - 1, colour: pickColour('pinball'),
      });
    }
    drawParticles();
  }

  /** Everything follows from the time, so the hourglass is exact however long a frame takes. */
  function hourglass() {
    const { duration = 1, colour_selectors: selectors = [] } = state.options.hourglass;
    startedAt ??= time;
    const elapsed = time - startedAt;
    const over = elapsed - duration;
    if (over >= 0 && over < BLINK_SECONDS && Math.floor(over * 2) % 2 === 0) return;

    const grains = Math.floor(amount / 2);
    const neck = amount - grains;
    const fall = Math.min(1, duration / 4);
    const interval = (duration - fall) / grains;
    const landed = over >= 0 ? grains : Math.max(0, Math.floor((elapsed - fall) / interval));
    let departed = landed;
    for (let grain = 0; grain < grains; grain += 1) {
      let height = grain;
      if (grain >= landed) {
        // The higher the sand below, the shorter the fall. The last grain lands when the time is up.
        const departure = fall * (1 - Math.sqrt(1 - grain / (grains - 1))) + (grain + 1) * interval;
        const fallen = (Math.max(0, elapsed - departure) / fall) ** 2 * (neck - 1);
        if (elapsed >= departure) {
          departed += 1;
          height = Math.round(neck - 1 - Math.min(fallen, neck - 1 - grain));
        } else {
          height = neck + grain - departed;
        }
      }
      light(height, state.getColour('hourglass', Math.floor((grain * selectors.length) / grains)), 1);
    }
  }

  return {
    start() {
      particles = [];
      startedAt = null;
      pause = 0;
      charge = 0;
      dropColour = null;
      emitter = 0;
      emitterDirection = 1;
      sparks = 0;
    },
    remaining() {
      const { duration = 0 } = state.options.hourglass;
      if (state.animation !== 'hourglass' || startedAt === null) return duration;
      return Math.max(0, Math.ceil(duration - (time - startedAt)));
    },
    /** Draws the next frame, both times are in seconds. */
    draw(effect: Effect, seconds: number, now: number) {
      time = now;
      const { direction } = state.options[effect];
      mirrored = direction === (effect === 'fireworks' || effect === 'pinball' ? 'down' : 'up');
      pixels.fill(0);
      switch (effect) {
        case 'fireworks': fireworks(seconds); break;
        case 'dripdrop': dripdrop(seconds); break;
        case 'sparkler': sparkler(seconds); break;
        case 'pinball': pinball(seconds); break;
        default: hourglass();
      }
    },
  };
}
