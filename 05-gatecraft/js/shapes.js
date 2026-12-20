// Gate symbols drawn as SVG paths inside an 80 x 60 part box. Pin positions live here too, so wires meet the leads.
import { CONFIG, PARTS } from "./config.js";

const NS = "http://www.w3.org/2000/svg";
export function svg(tag, attrs = {}) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

const W = CONFIG.partW * CONFIG.cell;
const H = CONFIG.partH * CONFIG.cell;

/** Pin centres relative to the part's top-left corner. */
export function pinOffsets(type) {
  const n = PARTS[type].inputs;
  const ins = n === 2 ? [H / 3, (2 * H) / 3] : n === 1 ? [H / 2] : [];
  return { inputs: ins.map((y) => ({ x: 0, y })), output: PARTS[type].output ? { x: W, y: H / 2 } : null };
}

// Body outlines (filled) and the x where each lead meets the body.
const BODY = {
  AND: { d: "M14 8H38A22 22 0 0 1 38 52H14Z", inTo: 14, outFrom: 60 },
  OR: { d: "M12 8C36 8 54 18 64 30C54 42 36 52 12 52Q22 30 12 8Z", inTo: 18, outFrom: 64 },
  XOR: { d: "M18 8C40 8 56 18 66 30C56 42 40 52 18 52Q28 30 18 8Z", extra: "M11 8Q21 30 11 52", inTo: 15, outFrom: 66 },
  NOT: { d: "M16 10L54 30L16 50Z", bubble: 59, inTo: 16, outFrom: 64 },
  NAND: { d: "M10 8H32A22 22 0 0 1 32 52H10Z", bubble: 59, inTo: 10, outFrom: 64 },
  NOR: { d: "M8 8C30 8 46 18 54 30C46 42 30 52 8 52Q18 30 8 8Z", bubble: 59, inTo: 14, outFrom: 64 },
  INPUT: { d: "M10 16H58A6 6 0 0 1 64 22V38A6 6 0 0 1 58 44H10A6 6 0 0 1 4 38V22A6 6 0 0 1 10 16Z", outFrom: 64 },
  LED: { d: "M44 12A18 18 0 1 1 43.9 12Z", inTo: 26 },
  CLOCK: { d: "M10 14H54A6 6 0 0 1 60 20V40A6 6 0 0 1 54 46H10A6 6 0 0 1 4 40V20A6 6 0 0 1 10 14Z", wave: "M12 38H20V22H32V38H44V22H52", outFrom: 60 },
};

/** Static drawing of a part: leads, body and label. Returns { node, value } where value is the text that shows 1/0. */
export function drawPart(type) {
  const g = svg("g", { class: "glyph" });
  const body = BODY[type];
  const { inputs, output } = pinOffsets(type);
  for (const p of inputs) g.append(svg("path", { class: "lead", d: `M${p.x} ${p.y}H${body.inTo}` }));
  if (output) g.append(svg("path", { class: "lead lead-out", d: `M${body.outFrom} ${output.y}H${output.x}` }));
  if (body.extra) g.append(svg("path", { class: "outline", d: body.extra, fill: "none" }));
  g.append(svg("path", { class: "body", d: body.d }));
  if (body.bubble) g.append(svg("circle", { class: "body", cx: body.bubble, cy: 30, r: 5 }));
  if (body.wave) g.append(svg("path", { class: "outline wave", d: body.wave, fill: "none" }));
  let value = null;
  if (type === "INPUT") {
    g.append(svg("rect", { class: "knob", x: 8, y: 20, width: 24, height: 20, rx: 4 }));
    value = svg("text", { class: "value", x: 46, y: 34.5, "text-anchor": "middle" });
  } else if (type === "LED") {
    value = svg("text", { class: "value", x: 44, y: 34.5, "text-anchor": "middle" });
  } else if (type !== "CLOCK") {
    const x = { NOT: 29, AND: 34, NAND: 29, NOR: 29 }[type] ?? 36;
    g.append(Object.assign(svg("text", { class: "tag", x, y: 33.5, "text-anchor": "middle" }), { textContent: type }));
  }
  if (value) g.append(value);
  return { node: g, value };
}

/** Small icon for the parts bin: the same glyph scaled into a 40 x 30 box. */
export function partIcon(type) {
  const icon = svg("svg", { viewBox: `0 0 ${W} ${H}`, width: 40, height: 30, "aria-hidden": "true", class: `icon icon-${type}` });
  icon.append(drawPart(type).node);
  return icon;
}
