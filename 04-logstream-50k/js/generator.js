// Log source (decision D9): 50,000 seeded logs, then a live stream at CONFIG.ratePerSecond.
// Interface: loadInitial(onChunk) → Promise, start(onLogs), stop(). A provided generator can replace this file.
import { CONFIG, LEVELS, LEVEL_WEIGHTS, SERVICES, TEMPLATES, PATHS } from "./config.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSource(config = CONFIG) {
  const rand = mulberry32(config.seed);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const totalWeight = LEVELS.reduce((s, l) => s + LEVEL_WEIGHTS[l], 0);
  let nextId = 0;
  let clock = Date.now() - config.initialLogs * (1000 / config.ratePerSecond);
  let timer = 0;
  let owed = 0;
  let last = 0;

  function level() {
    let r = rand() * totalWeight;
    for (const l of LEVELS) { r -= LEVEL_WEIGHTS[l]; if (r < 0) return l; }
    return LEVELS[0];
  }

  function fill(template) {
    return template.replace(/\{(n|id|ms|path|ip)\}/g, (_, key) => {
      if (key === "n") return String(1 + Math.floor(rand() * 99));
      if (key === "id") return Math.floor(rand() * 0xffffff).toString(16).padStart(6, "0");
      if (key === "ms") return String(3 + Math.floor(rand() * 2400));
      if (key === "path") return pick(PATHS);
      return `10.0.${Math.floor(rand() * 8)}.${1 + Math.floor(rand() * 250)}`;
    });
  }

  function make(ts) {
    const lv = level();
    return { id: nextId++, ts, level: lv, service: pick(SERVICES), message: fill(pick(TEMPLATES[lv])) };
  }

  function batch(count, spacing) {
    const out = new Array(count);
    for (let i = 0; i < count; i++) { clock += spacing; out[i] = make(Math.round(clock)); }
    return out;
  }

  /** Generates the initial logs a chunk per frame; onChunk(logs, doneCount) after each chunk. */
  function loadInitial(onChunk) {
    return new Promise((resolve) => {
      let done = 0;
      const step = () => {
        const n = Math.min(config.loadChunk, config.initialLogs - done);
        done += n;
        onChunk(batch(n, 1000 / config.ratePerSecond), done);
        if (done < config.initialLogs) requestAnimationFrame(step);
        else { clock = Math.max(clock, Date.now()); resolve(); }
      };
      requestAnimationFrame(step);
    });
  }

  /** Emits the logs that are due on each tick, so the rate holds even when timers are throttled. */
  function start(onLogs) {
    if (timer) return;
    last = performance.now();
    timer = setInterval(() => {
      const now = performance.now();
      owed += ((now - last) / 1000) * config.ratePerSecond;
      last = now;
      const n = Math.min(Math.floor(owed), config.ratePerSecond * 5);
      owed -= Math.floor(owed);
      if (!n) return;
      clock = Math.max(clock, Date.now() - 1000);
      onLogs(batch(n, 1000 / config.ratePerSecond));
    }, config.tickMs);
  }

  function stop() { clearInterval(timer); timer = 0; owed = 0; }

  return { loadInitial, start, stop, get running() { return timer !== 0; } };
}
