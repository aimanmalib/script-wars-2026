// Double-buffered tick: every part reads the wire values left by the previous tick and writes into nextStates.
// Nothing is written back until every part has been evaluated, so feedback loops never recurse.
import { PARTS } from "./config.js";

export function evaluateGate(part, inputs) {
  const [a = 0, b = 0] = inputs;
  switch (part.type) {
    case "AND": return a & b;
    case "OR": return a | b;
    case "XOR": return a ^ b;
    case "NOT": return a ? 0 : 1;
    case "NAND": return a & b ? 0 : 1;
    case "NOR": return a | b ? 0 : 1;
    case "INPUT": return part.on;
    case "LED": return a;
    default: return 0;
  }
}

/** One tick. Returns true when any part output or wire value changed. */
export function stepSimulation(circuit) {
  const index = circuit.inputIndex();
  const nextStates = new Map();
  for (const part of circuit.parts.values()) {
    const inputs = [];
    for (let pin = 0; pin < PARTS[part.type].inputs; pin++) inputs.push(index.get(circuit.key(part.id, pin))?.value ?? 0);
    nextStates.set(part.id, evaluateGate(part, inputs));
  }
  let changed = false;
  for (const [id, value] of nextStates) {
    const part = circuit.parts.get(id);
    if (part.out !== value) { part.out = value; changed = true; }
  }
  for (const wire of circuit.wires.values()) {
    const value = circuit.parts.get(wire.from)?.out ?? 0;
    if (wire.value !== value) { wire.value = value; changed = true; }
  }
  return changed;
}
