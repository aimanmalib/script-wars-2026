// Draws the circuit into the fixed-grid SVG and keeps it in step with the circuit's change events.
import { CONFIG } from "./config.js";
import { svg, drawPart, pinOffsets } from "./shapes.js";

export function createBoard(root, circuit, label) {
  const C = CONFIG.cell;
  const width = CONFIG.cols * C, height = CONFIG.rows * C;
  root.setAttribute("viewBox", `0 0 ${width} ${height}`);
  root.setAttribute("width", width);
  root.setAttribute("height", height);

  const defs = svg("defs");
  const dots = svg("pattern", { id: "grid-dots", width: C, height: C, patternUnits: "userSpaceOnUse" });
  dots.append(svg("circle", { class: "grid-dot", cx: 0.75, cy: 0.75, r: 0.75 }));
  const major = svg("pattern", { id: "grid-major", width: C * 4, height: C * 4, patternUnits: "userSpaceOnUse" });
  major.append(svg("circle", { class: "grid-major", cx: 1, cy: 1, r: 1.25 }));
  defs.append(dots, major);
  const wiresLayer = svg("g", { class: "wires" });
  const partsLayer = svg("g", { class: "parts" });
  const pending = svg("path", { class: "pending", d: "" });
  root.append(defs, svg("rect", { class: "grid", width, height, fill: "url(#grid-dots)" }),
    svg("rect", { class: "grid", width, height, fill: "url(#grid-major)" }), wiresLayer, partsLayer, pending);

  const partEls = new Map();   // part id -> { g, value, pins: [inputs..., output] }
  const wireEls = new Map();   // wire id -> { g, line, hit }

  const pinPoint = (part, pin) => {
    const o = pinOffsets(part.type);
    const p = pin === "out" ? o.output : o.inputs[pin];
    return { x: part.x * C + p.x, y: part.y * C + p.y };
  };
  const curve = (a, b) => {
    const dx = Math.max(Math.abs(b.x - a.x) / 2, 40);
    return `M${a.x} ${a.y}C${a.x + dx} ${a.y} ${b.x - dx} ${b.y} ${b.x} ${b.y}`;
  };

  function addPart(part) {
    const g = svg("g", { class: "part", tabindex: 0, role: part.type === "INPUT" ? "switch" : "button", "data-id": part.id, "data-type": part.type });
    const { node, value } = drawPart(part.type);
    const pins = [];
    const { inputs, output } = pinOffsets(part.type);
    inputs.forEach((p, i) => pins.push(pinNode(p, "in", i)));
    if (output) pins.push(pinNode(output, "out", "out"));
    g.append(svg("rect", { class: "hitbox", x: 4, y: 2, width: CONFIG.partW * C - 8, height: CONFIG.partH * C - 4, rx: 8 }),
      node, ...(part.label ? [Object.assign(svg("text", { class: "label", x: (CONFIG.partW * C) / 2, y: -7, "text-anchor": "middle" }), { textContent: part.label })] : []),
      svg("rect", { class: "sel", x: -3, y: -3, width: CONFIG.partW * C + 6, height: CONFIG.partH * C + 6, rx: 10 }), ...pins);
    partsLayer.append(g);
    partEls.set(part.id, { g, value, pins });
    place(part);
  }

  function pinNode(p, dir, pin) {
    const g = svg("g", { class: `pin pin-${dir}`, "data-pin": pin });
    g.append(svg("circle", { class: "pin-hit", cx: p.x, cy: p.y, r: CONFIG.pinHit }), svg("circle", { class: "pin-dot", cx: p.x, cy: p.y, r: 4.5 }));
    return g;
  }

  function place(part) {
    partEls.get(part.id).g.setAttribute("transform", `translate(${part.x * C} ${part.y * C})`);
    for (const w of circuit.wires.values()) if (w.from === part.id || w.to === part.id) route(w);
  }

  function addWire(wire) {
    const g = svg("g", { class: "wire", "data-id": wire.id, "data-from": wire.from, "data-to": wire.to });
    const hit = svg("path", { class: "wire-hit", "stroke-width": CONFIG.wireHit });
    const line = svg("path", { class: "wire-line" });
    g.append(hit, line);
    wiresLayer.append(g);
    wireEls.set(wire.id, { g, line, hit });
    route(wire);
  }

  function route(wire) {
    const el = wireEls.get(wire.id);
    if (!el) return;
    const d = curve(pinPoint(circuit.parts.get(wire.from), "out"), pinPoint(circuit.parts.get(wire.to), wire.pin));
    el.line.setAttribute("d", d);
    el.hit.setAttribute("d", d);
  }

  /** Writes HIGH/LOW onto every part, pin and wire. Called after each tick and after edits. */
  function paint() {
    const index = circuit.inputIndex();
    for (const part of circuit.parts.values()) {
      const el = partEls.get(part.id);
      const state = String(part.type === "INPUT" ? part.on : part.out);
      if (el.g.dataset.state !== state) el.g.dataset.state = state;
      if (el.value && el.value.textContent !== state) el.value.textContent = state;
      el.pins.forEach((pinEl) => {
        const pin = pinEl.dataset.pin;
        const v = String(pin === "out" ? part.out : index.get(circuit.key(part.id, Number(pin)))?.value ?? 0);
        if (pinEl.dataset.state !== v) pinEl.dataset.state = v;
      });
      const name = label(part, state, index);
      if (el.g.getAttribute("aria-label") !== name) el.g.setAttribute("aria-label", name);
      if (part.type === "INPUT") el.g.setAttribute("aria-checked", part.on ? "true" : "false");
    }
    for (const wire of circuit.wires.values()) {
      const el = wireEls.get(wire.id), state = String(wire.value);
      if (el.g.dataset.state !== state) el.g.dataset.state = state;
    }
    root.dataset.parts = circuit.parts.size;
    root.dataset.wires = circuit.wires.size;
  }

  circuit.on((c) => {
    if (c.kind === "add") addPart(c.part);
    else if (c.kind === "move") place(c.part);
    else if (c.kind === "remove") {
      partEls.get(c.part.id)?.g.remove();
      partEls.delete(c.part.id);
      c.wires.forEach((id) => { wireEls.get(id)?.g.remove(); wireEls.delete(id); });
    } else if (c.kind === "connect") addWire(c.wire);
    else if (c.kind === "disconnect") { wireEls.get(c.wire.id)?.g.remove(); wireEls.delete(c.wire.id); }
    paint();
  });

  return {
    paint,
    partEl: (id) => partEls.get(id)?.g ?? null,
    select(id) {
      for (const [pid, el] of partEls) el.g.classList.toggle("is-selected", pid === id);
    },
    /** Rubber-band wire from a part's output (or to an input) while the user picks the other end. */
    showPending(end, at) {
      if (!end) { pending.setAttribute("d", ""); root.classList.remove("is-wiring"); return; }
      root.classList.add("is-wiring");
      const p = pinPoint(circuit.parts.get(end.id), end.pin);
      pending.setAttribute("d", end.pin === "out" ? curve(p, at ?? p) : curve(at ?? p, p));
    },
    toBoard(clientX, clientY) {
      const m = root.getScreenCTM().inverse();
      const pt = new DOMPoint(clientX, clientY).matrixTransform(m);
      return { x: pt.x, y: pt.y };
    },
  };
}
