// Directed graph state: parts (nodes with pins) and wires (output pin -> input pin). No DOM here.
import { CONFIG, PARTS } from "./config.js";

export function createCircuit() {
  const parts = new Map();   // id -> { id, type, x, y, out, on }
  const wires = new Map();   // id -> { id, from, to, pin, value }
  let seq = 1;               // next free number for both "p" and "w" ids
  const listeners = new Set();
  const emit = (change) => listeners.forEach((fn) => fn(change));

  const key = (to, pin) => `${to}:${pin}`;
  const fits = (x, y, skip) => x >= 0 && y >= 0 && x + CONFIG.partW <= CONFIG.cols && y + CONFIG.partH <= CONFIG.rows &&
    ![...parts.values()].some((p) => p.id !== skip &&
      x < p.x + CONFIG.partW && p.x < x + CONFIG.partW && y < p.y + CONFIG.partH && p.y < y + CONFIG.partH);

  function freeSlot() {
    const o = CONFIG.slotOrigin;
    for (let y = o; y + CONFIG.partH <= CONFIG.rows; y += CONFIG.slotStepY) {
      for (let x = o; x + CONFIG.partW <= CONFIG.cols; x += CONFIG.slotStepX) if (fits(x, y)) return { x, y };
    }
    return null;
  }

  function add(type, at = freeSlot()) {
    if (!PARTS[type] || !at) return null;
    const part = { id: `p${seq++}`, type, x: at.x, y: at.y, out: 0, on: 0 };
    parts.set(part.id, part);
    emit({ kind: "add", part });
    return part;
  }

  /** Moves a part to a grid cell, clamped to the board. Returns false when the cell is taken. */
  function move(id, x, y) {
    const part = parts.get(id);
    if (!part) return false;
    x = Math.max(0, Math.min(CONFIG.cols - CONFIG.partW, Math.round(x)));
    y = Math.max(0, Math.min(CONFIG.rows - CONFIG.partH, Math.round(y)));
    if ((x === part.x && y === part.y) || !fits(x, y, id)) return false;
    part.x = x; part.y = y;
    emit({ kind: "move", part });
    return true;
  }

  /** Removes a part and every wire that touches it, so no wire can point at a missing part. */
  function remove(id) {
    const part = parts.get(id);
    if (!part) return [];
    const dropped = [...wires.values()].filter((w) => w.from === id || w.to === id).map((w) => w.id);
    dropped.forEach((wid) => wires.delete(wid));
    parts.delete(id);
    emit({ kind: "remove", part, wires: dropped });
    return dropped;
  }

  /** Output of `from` -> input `pin` of `to`. An input takes one driver, so an existing wire there is replaced. */
  function connect(from, to, pin) {
    const a = parts.get(from), b = parts.get(to);
    if (!a || !b || !PARTS[a.type].output || pin < 0 || pin >= PARTS[b.type].inputs) return null;
    const old = inputWire(to, pin);
    if (old && old.from === from) return old;
    if (old) disconnect(old.id);
    const wire = { id: `w${seq++}`, from, to, pin, value: a.out };
    wires.set(wire.id, wire);
    emit({ kind: "connect", wire });
    return wire;
  }

  function disconnect(id) {
    const wire = wires.get(id);
    if (!wire) return false;
    wires.delete(id);
    emit({ kind: "disconnect", wire });
    return true;
  }

  function inputWire(to, pin) {
    for (const w of wires.values()) if (w.to === to && w.pin === pin) return w;
    return null;
  }

  /** Map "partId:pin" -> wire, rebuilt once per tick so each gate finds its inputs without a scan. */
  function inputIndex() {
    const index = new Map();
    for (const w of wires.values()) index.set(key(w.to, w.pin), w);
    return index;
  }

  function toggle(id) {
    const part = parts.get(id);
    if (!part || part.type !== "INPUT") return false;
    part.on = part.on ? 0 : 1;
    emit({ kind: "toggle", part });
    return true;
  }

  /** Plain-data copy of the board: what export and auto-save write. Wire values are left out; they follow part outputs. */
  function snapshot() {
    return {
      parts: [...parts.values()].map(({ id, type, x, y, out, on, label }) => ({ id, type, x, y, out, on, ...(label ? { label } : {}) })),
      wires: [...wires.values()].map(({ id, from, to, pin }) => ({ id, from, to, pin })),
    };
  }

  /**
   * Replaces the whole board with data that io.js has already checked. Imported ids are kept, and `seq` moves past
   * the highest number in use, so a part placed after an import can never reuse an imported id.
   */
  function restore(data) {
    for (const id of [...parts.keys()]) remove(id);
    let top = 0;
    const num = (id) => Number(id.slice(1));
    for (const p of data.parts) {
      const part = { id: p.id, type: p.type, x: p.x, y: p.y, out: p.out ?? 0, on: p.on ?? 0, ...(p.label ? { label: p.label } : {}) };
      parts.set(part.id, part);
      top = Math.max(top, num(part.id));
      emit({ kind: "add", part });
    }
    for (const w of data.wires) {
      const wire = { id: w.id, from: w.from, to: w.to, pin: w.pin, value: parts.get(w.from).out };
      wires.set(wire.id, wire);
      top = Math.max(top, num(wire.id));
      emit({ kind: "connect", wire });
    }
    seq = top + 1;
    emit({ kind: "restore" });
  }

  return {
    parts, wires, key, add, move, remove, connect, disconnect, inputWire, inputIndex, toggle, freeSlot, snapshot, restore,
    get nextId() { return seq; },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
