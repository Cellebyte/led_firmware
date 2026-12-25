import random

from errors import VALUE_NOT_IN_LIST
from objects.animation import Animation

import animations.effect
from animations.effect import UNIT

FULL = 65535
BALL_SIZE = 3 * UNIT


def between(low: int, high: int) -> int:
    return low + (random.getrandbits(10) * (high - low + 1) >> 10)


class Particle:
    """The velocity, gravity and fade are changes per tick, the drag is a share of 256."""

    def __init__(
        self,
        colour: tuple[int, int, int],
        position: int,
        velocity: int,
        gravity: int = 0,
        drag: int = 0,
        brightness: int = FULL,
        fade: int = 0,
        tail: int = 0,
        bursts: list[tuple[int, int, int]] = (),
    ):
        self.colour = colour
        self.position = position
        self.velocity = velocity
        self.gravity = gravity
        self.drag = drag
        self.brightness = brightness
        self.fade = fade
        # LEDs which glow behind the particle
        self.tail = tail
        # Rockets and drops turn into other particles of these colours
        self.bursts = bursts


class Particles(animations.effect.Effect):
    ANIMATION: Animation = Animation("particles")
    EFFECTS = ["fireworks", "dripdrop", "sparkler", "pinball"]
    MAX_PARTICLES = 30

    def __init__(self, *args):
        super().__init__(*args)
        self.length = self.leds.len_leds * UNIT
        self.top_position = self.top * UNIT
        self.start()

    def start(self):
        self.particles = []
        self.pause = 0
        self.charge = 0
        self.drop_colours = None
        self.next_colour = 0
        self.emitter = 0
        self.emitter_direction = 1
        self.sparks = 0

    @property
    def effect(self) -> str:
        return self.store.load(self.get_key("effect"), default=self.EFFECTS[0])

    @property
    def speed(self) -> int:
        return self.store.load(self.get_key("speed"), default=50)

    @property
    def density(self) -> int:
        return self.store.load(self.get_key("density"), default=50)

    def apply(self, data: dict) -> bool:
        changed = self.apply_number(data, "speed", 1, 100)
        changed = self.apply_number(data, "density", 1, 100) or changed
        if "effect" in data and data["effect"] != self.effect:
            if data["effect"] not in self.EFFECTS:
                raise ValueError(
                    VALUE_NOT_IN_LIST(
                        self.__class__.__name__, "effect", data["effect"], self.EFFECTS
                    )
                )
            self.store.save(self.get_key("effect"), data["effect"])
            changed = True
        return super().apply(data) or changed

    def update(self, data: dict):
        previous = self.effect
        super().update(data)
        if self.effect != previous:
            self.start()
        return self

    def as_dict(self):
        options = super().as_dict()
        options["effect"] = self.effect
        options["speed"] = self.speed
        options["density"] = self.density
        return options

    def pick_colour(self) -> tuple[int, int, int]:
        return self.get_colour(between(0, len(self.colour_selectors) - 1))

    def next_colours(self) -> list[tuple[int, int, int]]:
        """Returns all colours, each of them is the first one in turn."""
        amount = len(self.colour_selectors)
        first = self.next_colour % amount
        self.next_colour = first + 1
        return [self.get_colour((first + i) % amount) for i in range(amount)]

    def emit(self, *args, **kwargs):
        if len(self.particles) < self.MAX_PARTICLES:
            self.particles.append(Particle(*args, **kwargs))

    def move_particles(self):
        for particle in self.particles:
            particle.velocity += particle.gravity - (
                particle.velocity * particle.drag >> 8
            )
            particle.position += particle.velocity
            particle.brightness -= particle.fade
        self.particles = [p for p in self.particles if p.brightness > 0]

    def draw_particles(self):
        for particle in self.particles:
            behind = -UNIT if particle.velocity > 0 else UNIT
            position = particle.position
            size = particle.tail + 1
            for rest in range(size, 0, -1):
                self.light_between(
                    position,
                    particle.colour,
                    (particle.brightness >> 8) * rest * rest // (size * size),
                )
                position += behind

    def get_fall(self, speed: int) -> tuple[int, int]:
        """Returns the ticks a fall from the top takes and the gravity."""
        ticks = 150 - 115 * speed // 100
        return ticks, -(2 * self.top_position // (ticks * ticks))

    def step_fireworks(self, speed: int, density: int):
        self.move_particles()
        if not self.particles:
            self.pause -= 1
            if self.pause <= 0:
                self.pause = 150 * (100 - density) // 100
                ticks = 200 - 150 * speed // 100
                height = self.top_position * between(50, 90) // 100
                gravity = -(2 * height // (ticks * ticks))
                colours = self.next_colours()
                self.emit(
                    colours[0],
                    0,
                    -gravity * ticks,
                    gravity,
                    brightness=39321,
                    tail=6,
                    bursts=colours,
                )
            return
        rocket = self.particles[0]
        if rocket.bursts and rocket.velocity <= 0:
            self.particles = []
            main, *others = rocket.bursts
            fragments = 10 + density // 5
            for i in range(fragments):
                velocity = self.length * between(150, 300) // 50000
                # Every second fragment has the colour of the rocket, the others share the rest.
                self.emit(
                    others[i // 2 % len(others)] if others and i % 2 else main,
                    rocket.position,
                    velocity * (2 * i + 1 - fragments) // fragments,
                    rocket.gravity * 38 >> 8,
                    drag=6,
                    fade=FULL // between(40, 85),
                    tail=1,
                )

    def step_dripdrop(self, speed: int, density: int):
        _, gravity = self.get_fall(speed)
        self.move_particles()
        landed = [p for p in self.particles if p.position <= 0]
        if landed:
            self.particles = [p for p in self.particles if p.position > 0]
            for drop in landed:
                for i in range(3 if drop.bursts else 0):
                    self.emit(
                        drop.bursts[i % len(drop.bursts)],
                        UNIT // 10,
                        self.length * between(50, 150) // 50000,
                        gravity // 3,
                        brightness=45874,
                        fade=FULL // 50,
                    )
        # The next drop grows at the top until it is heavy enough to fall.
        if self.drop_colours is None:
            self.drop_colours = self.next_colours()
        self.charge += 1
        if self.charge >= self.get_drop_interval(density):
            self.emit(
                self.drop_colours[0],
                self.top_position,
                0,
                gravity,
                tail=4,
                bursts=self.drop_colours,
            )
            self.charge = 0
            self.drop_colours = self.next_colours()

    def get_drop_interval(self, density: int) -> int:
        return 150 - 135 * density // 100

    def step_sparkler(self, speed: int, density: int):
        self.move_particles()
        step = self.length * (5 + 3 * speed // 5) // 5000
        self.emitter += self.emitter_direction * step
        if not 0 <= self.emitter <= self.top_position:
            self.emitter = max(0, min(self.top_position, self.emitter))
            self.emitter_direction = -self.emitter_direction
        self.sparks += 100 + 3 * density
        while self.sparks >= 500:
            self.sparks -= 500
            self.emit(
                self.pick_colour(),
                self.emitter,
                self.length * between(-200, 200) // 50000,
                drag=10,
                fade=FULL // between(15, 40),
            )

    def step_pinball(self, speed: int, density: int):
        ticks, gravity = self.get_fall(speed)
        # Fast balls pass each other within a tick, so their order has to be known before they move.
        self.particles.sort(key=lambda particle: particle.position)
        self.move_particles()
        balls = [p for p in self.particles if p.fade == 0]
        for i in range(1, len(balls)):
            self.collide(balls[i - 1], balls[i])
        for ball in balls:
            ball.gravity = gravity
            if ball.position > self.top_position:
                ball.position = self.top_position
                ball.velocity = -(abs(ball.velocity) * 230 >> 8)
            elif ball.position < 0:
                ball.position = 0
                ball.velocity = abs(ball.velocity) * 205 >> 8
                # A ball which hardly bounces anymore fades and makes room for the next one.
                if ball.velocity < -gravity * ticks * 21 >> 8:
                    ball.velocity = 0
                    ball.gravity = 0
                    ball.fade = FULL // 50
        self.pause -= 1
        if self.pause <= 0 and len(balls) < 1 + density * 9 // 100:
            self.pause = 100 - 75 * density // 100
            self.emit(
                self.next_colours()[0],
                0,
                -gravity * ticks * between(77, 114) // 100,
                gravity,
                tail=2,
            )

    def collide(self, lower: Particle, upper: Particle):
        """Balls of the same mass exchange their velocities when they meet."""
        if (
            upper.position - lower.position >= BALL_SIZE
            or lower.velocity <= upper.velocity
        ):
            return
        middle = (lower.position + upper.position) // 2
        lower.position = middle - BALL_SIZE // 2
        upper.position = middle + BALL_SIZE // 2
        mean = (lower.velocity + upper.velocity) // 2
        difference = (lower.velocity - upper.velocity) * 243 >> 9
        lower.velocity = mean - difference
        upper.velocity = mean + difference

    def loop(self):
        effect = self.effect
        speed = self.speed
        density = self.density
        step = getattr(self, "step_" + effect)
        for _ in range(self.leds.ticks):
            step(speed, density)

        self.leds.pixels.clear()
        self.mirrored = self.direction == "down"
        if effect == "dripdrop" and self.drop_colours is not None:
            interval = self.get_drop_interval(density)
            level = 256 * self.charge * self.charge // (interval * interval)
            self.light(self.top, self.drop_colours[0], level)
        elif effect == "sparkler":
            self.light_between(self.emitter, self.pick_colour(), between(153, 256))
        self.draw_particles()
