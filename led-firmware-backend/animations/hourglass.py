import math
import time

from objects.animation import Animation

from animations import monotonic_ms
import animations.effect


class Hourglass(animations.effect.Effect):
    """A timer, everything follows from the time passed and not from the frames."""

    ANIMATION: Animation = Animation("hourglass")
    default_direction = "down"
    MAX_DURATION = 86400
    FALL_MS = 1000
    BLINK_MS = 5000

    started = None
    # The clock of the device starts over after some days, so the end is remembered.
    finished = False

    def start(self):
        self.started = None
        self.finished = False

    @property
    def duration(self) -> int:
        return self.store.load(self.get_key("duration"), default=300)

    @property
    def remaining(self) -> int:
        """Seconds left."""
        if self.started is None or self.leds.animation != self.ANIMATION:
            return self.duration
        if self.finished:
            return 0
        elapsed = time.ticks_diff(monotonic_ms(), self.started)
        return max(0, (self.duration * 1000 - elapsed + 999) // 1000)

    def apply(self, data: dict) -> bool:
        changed = self.apply_number(data, "duration", 1, self.MAX_DURATION)
        return super().apply(data) or changed

    def update(self, data: dict):
        previous = self.duration
        super().update(data)
        if self.duration != previous:
            self.start()
        return self

    def as_dict(self):
        options = super().as_dict()
        options["duration"] = self.duration
        options["remaining"] = self.remaining
        return options

    def draw_sand(self, first: int, last: int, height: int):
        """Draws the grains from first to last, several colours are layers."""
        colours = len(self.colour_selectors)
        grains = self.leds.len_leds // 2
        for index in range(colours):
            start = max(first, -(-index * grains // colours))
            end = min(last, -(-(index + 1) * grains // colours))
            self.fill(height + start - first, end - start, self.get_colour(index))

    def loop(self):
        now = monotonic_ms()
        if self.started is None:
            self.started = now
        duration = self.duration * 1000
        elapsed = time.ticks_diff(now, self.started)
        if elapsed >= duration + self.BLINK_MS:
            self.finished = True
        over = self.BLINK_MS if self.finished else elapsed - duration

        self.leds.pixels.clear()
        self.mirrored = self.direction == "up"
        grains = self.leds.len_leds // 2
        if over >= 0:
            if over >= self.BLINK_MS or over // 500 % 2:
                self.draw_sand(0, grains, 0)
            return

        neck = self.leds.len_leds - grains
        fall = min(self.FALL_MS, duration // 4)
        landed = max(0, (elapsed - fall) * grains // (duration - fall))
        departed = landed
        while departed < grains:
            # The higher the sand below, the shorter the fall. The last grain lands when the time is up.
            departure = int(fall * (1 - math.sqrt(1 - departed / (grains - 1))))
            departure += (departed + 1) * (duration - fall) // grains
            falling = elapsed - departure
            if falling < 0:
                break
            fallen = falling * falling * (neck - 1) // (fall * fall)
            height = max(departed, neck - 1 - fallen)
            colour = self.get_colour(departed * len(self.colour_selectors) // grains)
            self.light(height, colour, 256)
            departed += 1
        self.draw_sand(0, landed, 0)
        self.draw_sand(departed, grains, neck)
