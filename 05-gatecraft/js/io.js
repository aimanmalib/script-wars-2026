// Circuit files: the JSON schema, the checks an imported file must pass, and the browser side of export and import.
// check() never touches the board; a file that fails any check changes nothing.
import { CONFIG, PARTS } from "./config.js";

export const FORMAT = { app: "gatecraft", version: 1 };

/** The file export writes and auto-save stores: format tag, board size, parts and wires. */
export function toFile(circuit) {
  return { ...FORMAT, grid: { cols: CONFIG.cols, rows: CONFIG.rows }, ...circuit.snapshot() };
}

const bit = (v) => v === undefined || v === 0 || v === 1;
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const overlaps = (a, b) => a.x < b.x + CONFIG.partW && b.x < a.x + CONFIG.partW && a.y < b.y + CONFIG.partH && b.y < a.y + CONFIG.partH;

/**
 * Checks parsed JSON against the schema. Returns { ok: true, data } with a clean copy, or
 * { ok: false, why, at } where `why` names the failed rule and `at` the part or wire it failed on.
 */
export function check(raw) {
  const fail = (why, at = "") => ({ ok: false, why, at });
  if (!raw || typeof raw !== "object" || raw.app !== FORMAT.app || !Array.isArray(raw.parts) || !Array.isArray(raw.wires)) return fail("format");
  if (raw.version !== FORMAT.version) return fail("version", String(raw.version));
  const ids = new Set();
  const parts = new Map();
  for (const p of raw.parts) {
    const at = typeof p?.id === "string" ? p.id : "";
    if (!/^p\d{1,6}$/.test(at) || ids.has(at)) return fail("id", at);
    if (!PARTS[p.type]) return fail("type", at);
    if (!int(p.x, 0, CONFIG.cols - CONFIG.partW) || !int(p.y, 0, CONFIG.rows - CONFIG.partH)) return fail("place", at);
    if (!bit(p.out) || !bit(p.on)) return fail("bit", at);
    if (p.label !== undefined && (typeof p.label !== "string" || p.label.length > CONFIG.maxLabel)) return fail("label", at);
    const part = { id: at, type: p.type, x: p.x, y: p.y, out: p.out ?? 0, on: p.type === "INPUT" ? p.on ?? 0 : 0 };
    if (p.label) part.label = p.label;
    for (const other of parts.values()) if (overlaps(part, other)) return fail("overlap", at);
    ids.add(at);
    parts.set(at, part);
  }
  const fed = new Set();
  const wires = [];
  for (const w of raw.wires) {
    const at = typeof w?.id === "string" ? w.id : "";
    if (!/^w\d{1,6}$/.test(at) || ids.has(at)) return fail("id", at);
    const a = parts.get(w.from), b = parts.get(w.to);
    if (!a || !b || !PARTS[a.type].output || !int(w.pin, 0, PARTS[b.type].inputs - 1)) return fail("wire", at);
    if (fed.has(`${w.to}:${w.pin}`)) return fail("driven", at);
    fed.add(`${w.to}:${w.pin}`);
    ids.add(at);
    wires.push({ id: at, from: w.from, to: w.to, pin: w.pin });
  }
  return { ok: true, data: { parts: [...parts.values()], wires } };
}

/** Text -> check(). Bad JSON is a failed check, not an exception. */
export function parse(text) {
  try { return check(JSON.parse(text)); } catch { return { ok: false, why: "json", at: "" }; }
}

/** Downloads the circuit as a pretty-printed .json file. */
export function download(circuit, name = CONFIG.exportName) {
  const blob = new Blob([JSON.stringify(toFile(circuit), null, 2) + "\n"], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), CONFIG.revokeMs);
}

/** Reads a picked File. Resolves to a check() result; files over CONFIG.maxImportBytes are refused unread. */
export async function readFile(file) {
  if (file.size > CONFIG.maxImportBytes) return { ok: false, why: "size", at: "" };
  try { return parse(await file.text()); } catch { return { ok: false, why: "read", at: "" }; }
}
