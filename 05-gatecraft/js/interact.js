// Pointer and keyboard editing: drag parts on the grid, wire pin to pin, delete wires on click, keyboard equivalents.
import { CONFIG, PARTS } from "./config.js";

export function createInteract(root, board, circuit, { say, onSelect, onDragEnd = () => {} }) {
  let selected = null;
  let pending = null;   // { id, pin } where pin is "out" or an input index
  let drag = null;

  const partOf = (node) => node?.closest?.(".part")?.dataset.id ?? null;

  function select(id) {
    selected = id && circuit.parts.has(id) ? id : null;
    board.select(selected);
    onSelect(selected);
  }

  function cancelWire() {
    if (!pending) return;
    pending = null;
    board.showPending(null);
    say("wireCancelled");
  }

  function finish(from, to, pin) {
    pending = null;
    board.showPending(null);
    const wire = circuit.connect(from, to, pin);
    say(wire ? "wired" : "wireRejected", circuit.parts.get(from), circuit.parts.get(to), pin);
  }

  function pickPin(id, pin) {
    if (pending && pending.pin === "out" && pin !== "out") return finish(pending.id, id, pin);
    if (pending && pending.pin !== "out" && pin === "out") return finish(id, pending.id, pending.pin);
    pending = { id, pin };
    board.showPending(pending);
    say(pin === "out" ? "wireFromOutput" : "wireFromInput", circuit.parts.get(id));
  }

  function removeSelected() {
    if (!selected) return;
    const part = circuit.parts.get(selected);
    if (pending && pending.id === selected) cancelWire();
    const dropped = circuit.remove(selected);
    say("removed", part, dropped.length);
    select(null);
  }

  function nudge(id, dx, dy) {
    const p = circuit.parts.get(id);
    if (!circuit.move(id, p.x + dx, p.y + dy)) say("blocked");
  }

  root.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    const id = partOf(e.target);
    const pinEl = e.target.closest(".pin");
    if (id && pinEl) {
      e.preventDefault();
      const pin = pinEl.dataset.pin;
      pickPin(id, pin === "out" ? "out" : Number(pin));
      return;
    }
    if (!id) return;
    e.preventDefault();
    select(id);
    const part = circuit.parts.get(id);
    const scale = root.getScreenCTM()?.a || 1;
    drag = { id, sx: e.clientX, sy: e.clientY, ox: part.x, oy: part.y, scale, moved: false };
    addEventListener("pointermove", dragMove);
    addEventListener("pointerup", dragEnd);
    addEventListener("pointercancel", dragEnd);
  });

  function dragMove(e) {
    if (!drag) return;
    const dx = (e.clientX - drag.sx) / drag.scale, dy = (e.clientY - drag.sy) / drag.scale;
    if (!drag.moved && Math.hypot(dx, dy) < CONFIG.dragThreshold) return;
    drag.moved = true;
    root.classList.add("is-dragging");
    circuit.move(drag.id, drag.ox + dx / CONFIG.cell, drag.oy + dy / CONFIG.cell);
  }

  function dragEnd(e) {
    removeEventListener("pointermove", dragMove);
    removeEventListener("pointerup", dragEnd);
    removeEventListener("pointercancel", dragEnd);
    if (!drag) return;
    const { id, moved } = drag;
    drag = null;
    root.classList.remove("is-dragging");
    if (moved) { const p = circuit.parts.get(id); if (p) say("moved", p); onDragEnd(); }
    else if (e.type === "pointerup" && circuit.parts.get(id)?.type === "INPUT") { circuit.toggle(id); say("toggled", circuit.parts.get(id)); }
    board.partEl(id)?.focus({ preventScroll: true });
  }

  root.addEventListener("pointermove", (e) => { if (pending) board.showPending(pending, board.toBoard(e.clientX, e.clientY)); });

  // Wires and empty board space act on pointerup over the same spot (a tap that turns into a scroll is cancelled).
  // A delegated click is not used here because WebKit on touch does not send it to SVG shapes without handlers.
  let press = null;
  root.addEventListener("pointerdown", (e) => {
    if (partOf(e.target)) { press = null; return; }
    press = { wire: e.target.closest(".wire")?.dataset.id ?? null, x: e.clientX, y: e.clientY };
  });
  root.addEventListener("pointercancel", () => { press = null; });
  root.addEventListener("pointerup", (e) => {
    const p = press;
    press = null;
    if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > CONFIG.dragThreshold * 2) return;
    const here = e.target.closest?.(".wire")?.dataset.id ?? null;
    if (p.wire && here === p.wire) {
      const wire = circuit.wires.get(p.wire);
      if (wire && circuit.disconnect(wire.id)) say("unwired", circuit.parts.get(wire.from), circuit.parts.get(wire.to));
    } else if (!p.wire && !partOf(e.target)) { cancelWire(); select(null); }
  });

  root.addEventListener("focusin", (e) => { const id = partOf(e.target); if (id && id !== selected) select(id); });

  // Escape works wherever focus is: a pin tap does not move focus into the board.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || (!pending && !selected)) return;
    const hadFocus = partOf(document.activeElement);
    cancelWire();
    select(null);
    if (hadFocus) root.closest("[tabindex]")?.focus();
  });

  root.addEventListener("keydown", (e) => {
    const id = partOf(e.target);
    if (!id || e.altKey || e.ctrlKey || e.metaKey) return;
    const part = circuit.parts.get(id);
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const inputs = PARTS[part.type].inputs;
    if (step) nudge(id, ...step);
    else if (e.key === "Delete" || e.key === "Backspace") removeSelected();
    else if ((e.key === "w" || e.key === "W") && PARTS[part.type].output) pickPin(id, "out");
    else if (/^[12]$/.test(e.key) && pending && Number(e.key) <= inputs) pickPin(id, Number(e.key) - 1);
    else if ((e.key === "Enter" || e.key === " ") && pending?.pin === "out" && inputs) {
      const free = [...Array(inputs).keys()].find((pin) => !circuit.inputWire(id, pin));
      pickPin(id, free ?? 0);
    } else if ((e.key === "Enter" || e.key === " ") && part.type === "INPUT") { circuit.toggle(id); say("toggled", part); }
    else if (e.key === "u" || e.key === "U") {
      const into = [...circuit.wires.values()].filter((w) => w.to === id);
      into.forEach((w) => circuit.disconnect(w.id));
      say("unwiredInputs", part, into.length);
    } else return;
    e.preventDefault();
  });

  return { select, removeSelected, cancelWire, get selected() { return selected; }, get dragging() { return !!drag; } };
}
