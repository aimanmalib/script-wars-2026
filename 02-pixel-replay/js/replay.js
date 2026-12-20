// Time-lapse replay. It reads the separate log (never the undo stack), one cell per tick, with setTimeout.
// The delay is read again before every tick, so a speed change mid-replay applies from the next cell.

/**
 * createReplay({ cellMs, strokeGapMs }, { speed, onStart, onCell, onEntry, onEnd })
 * speed() returns the current multiplier; onCell(i, colour) paints; onEntry(n, total) marks a new log entry;
 * onEnd(finished) runs once, with false when stop() cut it short.
 */
export function createReplay(timing, hooks) {
  let timer = 0;
  let running = false;
  let frames = [];
  let at = 0;

  /** The log flattened to [entryIndex, cell, colour] frames, in the order they happened. */
  const flatten = (log) => log.flatMap((entry, n) => entry.c.map(([i, col]) => [n, i, col]));

  function tick() {
    if (!running) return;
    if (at >= frames.length) { finish(true); return; }
    const [n, i, col] = frames[at];
    const newEntry = at === 0 || frames[at - 1][0] !== n;
    if (newEntry) hooks.onEntry(n, frames[frames.length - 1][0] + 1);
    hooks.onCell(i, col);
    at++;
    const nextIsNewEntry = at < frames.length && frames[at][0] !== n;
    const delay = (nextIsNewEntry ? timing.strokeGapMs : timing.cellMs) / hooks.speed();
    timer = setTimeout(tick, delay);
  }

  function finish(done) {
    clearTimeout(timer);
    if (!running) return;
    running = false;
    hooks.onEnd(done);
  }

  return {
    start(log) {
      if (running) return false;
      frames = flatten(log);
      if (!frames.length) return false;
      at = 0;
      running = true;
      hooks.onStart();
      timer = setTimeout(tick, timing.strokeGapMs / hooks.speed());
      return true;
    },
    stop: () => finish(false),
    get running() { return running; },
  };
}
