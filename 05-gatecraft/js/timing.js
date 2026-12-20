// Live timing diagram: one square-wave row per toggle input, clock and LED, over the last CONFIG.timingTicks ticks.
// It samples once per simulated tick, so Pause freezes it and Step adds exactly one column.
import { CONFIG } from "./config.js";
import { svg } from "./shapes.js";

const TRACED = ["INPUT", "CLOCK", "LED"];

export function createTiming(root, circuit, { name }) {
  const traces = new Map();   // part id -> array of 0/1, oldest first
  const { timingTicks: N, timingRowH: H, timingLabelW: L } = CONFIG;
  let W = 600;
  let dirty = true;

  function sample() {
    for (const part of circuit.parts.values()) {
      if (!TRACED.includes(part.type)) continue;
      const t = traces.get(part.id) ?? [];
      t.push(part.type === "INPUT" ? part.on : part.out);
      if (t.length > N) t.shift();
      traces.set(part.id, t);
    }
    dirty = true;
  }

  circuit.on((change) => {
    if (change.kind === "remove" || change.kind === "restore") {
      for (const id of [...traces.keys()]) if (!circuit.parts.has(id)) traces.delete(id);
      dirty = true;
    }
  });

  function wave(t) {
    const dx = (W - L) / N, x0 = W - t.length * dx;
    const y = (v) => (v ? 6 : H - 6);
    let d = `M${x0} ${y(t[0])}`;
    t.forEach((v, i) => { d += `V${y(v)}H${x0 + (i + 1) * dx}`; });
    return d;
  }

  function paint() {
    const width = Math.round(root.getBoundingClientRect().width);
    if (!dirty && width === W) return;
    dirty = false;
    if (width > L * 2) W = width;
    const rows = [...circuit.parts.values()].filter((p) => TRACED.includes(p.type) && traces.get(p.id)?.length);
    root.replaceChildren();
    root.setAttribute("viewBox", `0 0 ${W} ${Math.max(rows.length, 1) * H}`);
    root.setAttribute("height", Math.max(rows.length, 1) * H);
    root.closest("[data-traces]")?.setAttribute("data-traces", rows.length);
    rows.forEach((part, r) => {
      const t = traces.get(part.id);
      const g = svg("g", { class: "trace", transform: `translate(0 ${r * H})`, "data-id": part.id, "data-type": part.type });
      g.append(svg("line", { class: "trace-rule", x1: L, x2: W, y1: H - 0.5, y2: H - 0.5 }));
      g.append(Object.assign(svg("text", { class: "trace-name", x: 8, y: H / 2 + 4 }), { textContent: name(part) }));
      g.append(svg("path", { class: "trace-wave", d: wave(t), "data-last": t[t.length - 1] }));
      root.append(g);
    });
  }

  return { sample, paint, get traces() { return traces; } };
}
