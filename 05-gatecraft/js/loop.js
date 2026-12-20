// Fixed-rate tick loop on animation frames. Time decides how many ticks run; a slow frame catches up, capped.
// Pause stops ticking, step() runs exactly one tick, speed is a stop on CONFIG.speeds (ticks per second).
import { CONFIG } from "./config.js";
import { stepSimulation } from "./sim.js";

export function createLoop(circuit, onTicks, onEach = () => {}) {
  let playing = CONFIG.playing, speed = CONFIG.speedIndex, ticks = 0, last = 0, owed = 0;
  const tickMs = () => 1000 / CONFIG.speeds[speed];

  function run(n) {
    let changed = false;
    for (let i = 0; i < n; i++) { changed = stepSimulation(circuit) || changed; ticks++; onEach(ticks); }
    onTicks(ticks, changed);
  }

  function frame(now) {
    if (playing) {
      owed += now - last;
      let n = Math.min(Math.floor(owed / tickMs()), CONFIG.maxCatchUpTicks);
      owed = n === CONFIG.maxCatchUpTicks ? 0 : owed - n * tickMs();
      if (n > 0) run(n);
    }
    last = now;
    requestAnimationFrame(frame);
  }

  return {
    start() { last = performance.now(); requestAnimationFrame(frame); },
    play() { playing = true; owed = 0; },
    pause() { playing = false; },
    step() { playing = false; run(1); },
    setSpeed(index) { speed = Math.max(0, Math.min(CONFIG.speeds.length - 1, index)); owed = 0; return CONFIG.speeds[speed]; },
    get playing() { return playing; },
    get speed() { return speed; },
    get ticks() { return ticks; },
  };
}
