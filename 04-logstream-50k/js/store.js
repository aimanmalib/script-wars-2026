// Log data: every log kept (bounded by CONFIG.maxLogs), the filtered view, and the search matches inside that view.
import { CONFIG, LEVELS } from "./config.js";

export function createStore(config = CONFIG) {
  const s = {
    all: [],            // every kept log, oldest first
    view: [],           // logs that pass the level filter, oldest first
    matches: [],        // indices into view whose message matches the search
    levels: new Set(LEVELS),
    matcher: null,
    received: 0,        // logs received since load, including dropped ones
    dropped: 0,
  };

  function admit(log) {
    if (!s.levels.has(log.level)) return;
    if (s.matcher && s.matcher.test(log.message)) s.matches.push(s.view.length);
    s.view.push(log);
  }

  /** Adds logs; returns how many view rows were dropped from the front (so the viewport can hold its place). */
  s.add = (logs) => {
    for (const log of logs) { s.all.push(log); admit(log); }
    s.received += logs.length;
    if (s.all.length <= config.maxLogs + config.trimBatch) return 0;
    const cut = s.all.length - config.maxLogs;
    const cutoffId = s.all[cut].id;
    s.all.splice(0, cut);
    s.dropped += cut;
    let v = 0;
    while (v < s.view.length && s.view[v].id < cutoffId) v++;
    if (v) {
      s.view.splice(0, v);
      s.matches = s.matches.filter((i) => i >= v).map((i) => i - v);
    }
    return v;
  };

  s.rebuild = () => {
    s.view = [];
    s.matches = [];
    for (const log of s.all) admit(log);
  };

  s.setLevel = (level, on) => { if (on) s.levels.add(level); else s.levels.delete(level); s.rebuild(); };
  s.setMatcher = (matcher) => { s.matcher = matcher; s.rebuild(); };

  /** Index in matches of the first match at or after view index `from` (wraps to 0). */
  s.matchFrom = (from) => {
    let lo = 0, hi = s.matches.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (s.matches[mid] < from) lo = mid + 1; else hi = mid; }
    return lo < s.matches.length ? lo : 0;
  };

  return s;
}
