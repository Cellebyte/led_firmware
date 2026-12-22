/**
 * The animations hourglass and particles of led-firmware-backend/animations.
 *
 * They calculate with integers like the firmware, so both show the same picture for the same
 * random numbers.
 */
import type { RGB } from '../src/types/api';
import type { StripState } from './strip.ts';

export type Effect = 'hourglass' | 'particles';

/** Positions are heights above the ground in fractions of a LED. */
const UNIT = 4096;
const FULL = 65535;
const MAX_PARTICLES = 30;
const BALL_SIZE = 3 * UNIT;
const FALL_MS = 1000;
const BLINK_MS = 5000;

/** The velocity, gravity and fade are changes per tick, the drag is a share of 256. */
interface Particle {
  colour: RGB;
  position: number;
  velocity: number;
  gravity: number;
  drag: number;
  brightness: number;
  fade: number;
  /** LEDs which glow behind the particle. */
  tail: number;
  /** Rockets and drops turn into other particles. */
  bursts: boolean;
}

/** Divides like the operator // of Python. */
const div = (dividend: number, divisor: number) => Math.floor(dividend / divisor);

export function createEffects(pixels: Uint8Array, state: StripState, random: () => number) {
  const amount = pixels.length / 3;
  const top = amount - 1;
  const stripLength = amount * UNIT;
  const topPosition = top * UNIT;
  let mirrored = false;

  let time = 0;
  let startedAt: number | null = null;
  let finished = false;

  let particles: Particle[] = [];
  let pause = 0;
  let charge = 0;
  let dropColour: RGB | null = null;
  let emitter = 0;
  let emitterDirection = 1;
  let sparks = 0;

  const between = (low: number, high: number) => (
    low + ((Math.floor(random() * 1024) * (high - low + 1)) >> 10)
  );

  function pickColour(): RGB {
    const { colour_selectors: selectors = [] } = state.options.particles;
    return state.getColour('particles', between(0, selectors.length - 1));
  }

  /** Adds light to one LED, the level 256 is the full brightness. */
  function light(height: number, { red, green, blue }: RGB, level: number) {
    if (height < 0 || height > top) return;
    const index = (mirrored ? top - height : height) * 3;
    [red, green, blue].forEach((channel, offset) => {
      pixels[index + offset] = Math.min(255, pixels[index + offset] + ((channel * level) >> 8));
    });
  }

  /** Shares the light between two LEDs, which makes slow movements smooth. */
  function lightBetween(position: number, colour: RGB, level: number) {
    const height = div(position, UNIT);
    const upper = (position - height * UNIT) >> 4;
    light(height, colour, (level * (256 - upper)) >> 8);
    light(height + 1, colour, (level * upper) >> 8);
  }

  function emit(particle: Pick<Particle, 'colour' | 'position' | 'velocity'> & Partial<Particle>) {
    if (particles.length < MAX_PARTICLES) {
      particles.push({
        gravity: 0, drag: 0, brightness: FULL, fade: 0, tail: 0, bursts: false, ...particle,
      });
    }
  }

  function moveParticles() {
    for (const particle of particles) {
      particle.velocity += particle.gravity - ((particle.velocity * particle.drag) >> 8);
      particle.position += particle.velocity;
      particle.brightness -= particle.fade;
    }
    particles = particles.filter(({ brightness }) => brightness > 0);
  }

  function drawParticles() {
    for (const { position, velocity, brightness, tail, colour } of particles) {
      const behind = velocity > 0 ? -UNIT : UNIT;
      const size = tail + 1;
      for (let rest = size; rest > 0; rest -= 1) {
        lightBetween(position + behind * (size - rest), colour, div((brightness >> 8) * rest * rest, size * size));
      }
    }
  }

  /** Returns the ticks a fall from the top takes and the gravity. */
  function getFall(speed: number) {
    const ticks = 150 - div(115 * speed, 100);
    return { ticks, gravity: -div(2 * topPosition, ticks * ticks) };
  }

  function stepFireworks(speed: number, density: number) {
    moveParticles();
    if (particles.length === 0) {
      pause -= 1;
      if (pause <= 0) {
        pause = div(150 * (100 - density), 100);
        const ticks = 200 - div(150 * speed, 100);
        const height = div(topPosition * between(50, 90), 100);
        const gravity = -div(2 * height, ticks * ticks);
        emit({
          colour: pickColour(), position: 0, velocity: -gravity * ticks, gravity, brightness: 39321, tail: 6, bursts: true,
        });
      }
      return;
    }
    const [rocket] = particles;
    if (rocket.bursts && rocket.velocity <= 0) {
      particles = [];
      const fragments = 10 + div(density, 5);
      for (let index = 0; index < fragments; index += 1) {
        const velocity = div(stripLength * between(150, 300), 50000);
        emit({
          colour: rocket.colour,
          position: rocket.position,
          velocity: div(velocity * (2 * index + 1 - fragments), fragments),
          gravity: (rocket.gravity * 38) >> 8,
          drag: 6,
          fade: div(FULL, between(40, 85)),
          tail: 1,
        });
      }
    }
  }

  const getDropInterval = (density: number) => 150 - div(135 * density, 100);

  function stepDripdrop(speed: number, density: number) {
    const { gravity } = getFall(speed);
    moveParticles();
    const landed = particles.filter(({ position }) => position <= 0);
    particles = particles.filter(({ position }) => position > 0);
    for (const drop of landed.filter(({ bursts }) => bursts)) {
      for (let splash = 0; splash < 3; splash += 1) {
        emit({
          colour: drop.colour,
          position: div(UNIT, 10),
          velocity: div(stripLength * between(50, 150), 50000),
          gravity: div(gravity, 3),
          brightness: 45874,
          fade: div(FULL, 50),
        });
      }
    }

    // The next drop grows at the top until it is heavy enough to fall.
    dropColour ??= pickColour();
    charge += 1;
    if (charge >= getDropInterval(density)) {
      emit({
        colour: dropColour, position: topPosition, velocity: 0, gravity, tail: 4, bursts: true,
      });
      charge = 0;
      dropColour = pickColour();
    }
  }

  function stepSparkler(speed: number, density: number) {
    moveParticles();
    emitter += emitterDirection * div(stripLength * (5 + div(3 * speed, 5)), 5000);
    if (emitter < 0 || emitter > topPosition) {
      emitter = Math.max(0, Math.min(topPosition, emitter));
      emitterDirection = -emitterDirection;
    }
    sparks += 100 + 3 * density;
    for (; sparks >= 500; sparks -= 500) {
      emit({
        colour: pickColour(),
        position: emitter,
        velocity: div(stripLength * between(-200, 200), 50000),
        drag: 10,
        fade: div(FULL, between(15, 40)),
      });
    }
  }

  /** Balls of the same mass exchange their velocities when they meet. */
  function collide(lower: Particle, upper: Particle) {
    if (upper.position - lower.position >= BALL_SIZE || lower.velocity <= upper.velocity) return;
    const middle = div(lower.position + upper.position, 2);
    lower.position = middle - BALL_SIZE / 2;
    upper.position = middle + BALL_SIZE / 2;
    const mean = div(lower.velocity + upper.velocity, 2);
    const difference = ((lower.velocity - upper.velocity) * 243) >> 9;
    lower.velocity = mean - difference;
    upper.velocity = mean + difference;
  }

  function stepPinball(speed: number, density: number) {
    const { ticks, gravity } = getFall(speed);
    // Fast balls pass each other within a tick, so their order has to be known before they move.
    particles.sort((a, b) => a.position - b.position);
    moveParticles();
    const balls = particles.filter(({ fade }) => fade === 0);
    balls.forEach((ball, index) => { if (index > 0) collide(balls[index - 1], ball); });
    for (const ball of balls) {
      ball.gravity = gravity;
      if (ball.position > topPosition) {
        ball.position = topPosition;
        ball.velocity = -((Math.abs(ball.velocity) * 230) >> 8);
      } else if (ball.position < 0) {
        ball.position = 0;
        ball.velocity = (Math.abs(ball.velocity) * 205) >> 8;
        // A ball which hardly bounces anymore fades and makes room for the next one.
        if (ball.velocity < (-gravity * ticks * 21) >> 8) {
          Object.assign(ball, { velocity: 0, gravity: 0, fade: div(FULL, 50) });
        }
      }
    }
    pause -= 1;
    if (pause <= 0 && balls.length < 1 + div(density * 9, 100)) {
      pause = 100 - div(75 * density, 100);
      emit({
        colour: pickColour(), position: 0, velocity: div(-gravity * ticks * between(77, 114), 100), gravity, tail: 2,
      });
    }
  }

  function drawParticleEffect(ticks: number) {
    const {
      effect = 'fireworks', speed = 50, density = 50, direction,
    } = state.options.particles;
    const step = {
      fireworks: stepFireworks, dripdrop: stepDripdrop, sparkler: stepSparkler, pinball: stepPinball,
    }[effect];
    for (let tick = 0; tick < ticks; tick += 1) step(speed, density);

    mirrored = direction === 'down';
    if (effect === 'dripdrop' && dropColour) {
      light(top, dropColour, div(256 * charge * charge, getDropInterval(density) ** 2));
    } else if (effect === 'sparkler') {
      lightBetween(emitter, pickColour(), between(153, 256));
    }
    drawParticles();
  }

  /** Everything follows from the time passed and not from the frames. */
  function drawHourglass() {
    const { duration: seconds = 1, colour_selectors: selectors = [], direction } = state.options.hourglass;
    startedAt ??= time;
    const duration = seconds * 1000;
    const elapsed = time - startedAt;
    if (elapsed >= duration + BLINK_MS) finished = true;
    const over = finished ? BLINK_MS : elapsed - duration;

    mirrored = direction === 'up';
    const grains = div(amount, 2);
    const drawGrain = (grain: number, height: number) => (
      light(height, state.getColour('hourglass', div(grain * selectors.length, grains)), 256)
    );
    if (over >= 0) {
      if (over < BLINK_MS && div(over, 500) % 2 === 0) return;
      for (let grain = 0; grain < grains; grain += 1) drawGrain(grain, grain);
      return;
    }

    const neck = amount - grains;
    const fall = Math.min(FALL_MS, div(duration, 4));
    const landed = Math.max(0, div((elapsed - fall) * grains, duration - fall));
    let departed = landed;
    for (; departed < grains; departed += 1) {
      // The higher the sand below, the shorter the fall. The last grain lands when the time is up.
      const departure = Math.trunc(fall * (1 - Math.sqrt(1 - departed / (grains - 1))))
        + div((departed + 1) * (duration - fall), grains);
      const falling = elapsed - departure;
      if (falling < 0) break;
      const fallen = div(falling * falling * (neck - 1), fall * fall);
      drawGrain(departed, Math.max(departed, neck - 1 - fallen));
    }
    for (let grain = 0; grain < landed; grain += 1) drawGrain(grain, grain);
    for (let grain = departed; grain < grains; grain += 1) drawGrain(grain, neck + grain - departed);
  }

  return {
    start() {
      startedAt = null;
      finished = false;
      particles = [];
      pause = 0;
      charge = 0;
      dropColour = null;
      emitter = 0;
      emitterDirection = 1;
      sparks = 0;
    },
    /** Seconds left of the hourglass. */
    remaining() {
      const { duration = 0 } = state.options.hourglass;
      if (state.animation !== 'hourglass' || startedAt === null) return duration;
      return finished ? 0 : Math.max(0, div(duration * 1000 - (time - startedAt) + 999, 1000));
    },
    /** Draws the frame after this number of ticks at this time in milliseconds. */
    draw(effect: Effect, ticks: number, now: number) {
      time = Math.floor(now);
      pixels.fill(0);
      if (effect === 'hourglass') drawHourglass();
      else drawParticleEffect(ticks);
    },
  };
}
