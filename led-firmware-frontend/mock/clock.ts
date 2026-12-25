/** Replaces the timers and the date of this thread, returns a function which lets the time pass. */
export function installManualClock() {
  const timers = new Map<number, { due: number, callback: () => void }>();
  let now = Date.now();
  let lastId = 0;

  Date.now = () => now;
  Object.assign(globalThis, {
    setTimeout(callback: () => void, delay = 0) {
      lastId += 1;
      timers.set(lastId, { due: now + Math.max(1, delay), callback });
      return lastId;
    },
    clearTimeout: (id: number) => timers.delete(id),
  });

  return (milliseconds: number) => {
    const end = now + milliseconds;
    for (;;) {
      const [next] = [...timers].filter(([, { due }]) => due <= end).sort(([, a], [, b]) => a.due - b.due);
      if (!next) break;
      const [id, { due, callback }] = next;
      timers.delete(id);
      now = due;
      callback();
    }
    now = end;
  };
}
