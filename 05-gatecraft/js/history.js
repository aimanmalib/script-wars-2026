// Undo / redo over whole-board snapshots. One entry per finished edit: a drag is one entry, not one per grid cell.
// Toggling an input is using the circuit, not editing it, so it does not add an entry. Signal values are not compared.
import { CONFIG } from "./config.js";

export function createHistory(circuit, { busy = () => false, onChange = () => {} } = {}) {
  const shape = (snap) => JSON.stringify({
    parts: snap.parts.map(({ id, type, x, y, label }) => [id, type, x, y, label ?? ""]),
    wires: snap.wires.map(({ id, from, to, pin }) => [id, from, to, pin]),
  });
  let past = [], future = [], current = circuit.snapshot(), applying = false, queued = false;

  /** Records the board as one entry when its shape changed since the last entry. */
  function commit() {
    queued = false;
    if (busy()) return;
    const snap = circuit.snapshot();
    if (shape(snap) !== shape(current)) {
      past.push(current);
      if (past.length > CONFIG.historyLimit) past.shift();
      future = [];
    }
    current = snap;
    onChange();
  }

  function apply(from, to) {
    commit();
    if (!from.length) return false;
    to.push(current);
    current = from.pop();
    applying = true;
    circuit.restore(current);
    applying = false;
    onChange();
    return true;
  }

  circuit.on(() => {
    if (applying || queued) return;
    queued = true;
    queueMicrotask(commit);
  });

  return {
    commit,
    undo: () => apply(past, future),
    redo: () => apply(future, past),
    /** Starts a fresh history from the board as it is now (used once the saved board is restored on load). */
    reset() { past = []; future = []; current = circuit.snapshot(); onChange(); },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
  };
}
