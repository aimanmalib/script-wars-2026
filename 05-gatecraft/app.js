// GateCraft entry: wires the circuit model, the SVG board, editing and the tick loop together. Text lives in STRINGS.
import { $, el, store } from "../shared/dom.js";
import { CONFIG, PARTS } from "./js/config.js";
import { createCircuit } from "./js/circuit.js";
import { createLoop } from "./js/loop.js";
import { createBoard } from "./js/board.js";
import { createInteract } from "./js/interact.js";
import { partIcon } from "./js/shapes.js";
import { download, parse, readFile, toFile } from "./js/io.js";
import { createHistory } from "./js/history.js";
import { createTiming } from "./js/timing.js";

const STRINGS = {
  names: { AND: "AND gate", OR: "OR gate", XOR: "XOR gate", NOT: "NOT gate", NAND: "NAND gate", NOR: "NOR gate", INPUT: "Toggle input", LED: "LED output", CLOCK: "Clock pulse" },
  short: { AND: "AND", OR: "OR", XOR: "XOR", NOT: "NOT", NAND: "NAND", NOR: "NOR", INPUT: "Toggle", LED: "LED", CLOCK: "Clock" },
  play: "Play",
  pause: "Pause",
  rate: (n) => `${n} tick${n === 1 ? "" : "s"}/s`,
  rateLong: (n) => `${n} tick${n === 1 ? "" : "s"} per second`,
  addLabel: (type) => `Add ${STRINGS.names[type]}`,
  level: (v) => (v === "1" || v === 1 ? "high" : "low"),
  pin: (part, pin) => (PARTS[part.type].inputs > 1 ? `input ${pin + 1}` : "its input"),
  partLabel: (part, state) => `${STRINGS.names[part.type]} ${part.label ? `${part.label} ` : ""}${part.id}, column ${part.x + 1}, row ${part.y + 1}, ${STRINGS.level(state)}`,
  idle: "Pick a part to add it. Drag parts to move them; click an output pin, then an input pin, to wire them.",
  say: {
    added: (p) => `Added ${STRINGS.names[p.type]} ${p.id}.`,
    full: () => "The board is full. Delete a part or drag parts closer together to make room.",
    moved: (p) => `Moved ${p.id} to column ${p.x + 1}, row ${p.y + 1}.`,
    blocked: () => "That cell is taken or off the board.",
    removed: (p, n) => `Deleted ${STRINGS.names[p.type]} ${p.id} and ${n} wire${n === 1 ? "" : "s"} attached to it.`,
    toggled: (p) => `${p.id} is now ${STRINGS.level(p.on)}.`,
    wireFromOutput: (p) => `Wiring from the output of ${p.id}. Click an input pin to connect, or press Escape to cancel.`,
    wireFromInput: (p) => `Wiring into ${p.id}. Click an output pin to connect, or press Escape to cancel.`,
    wired: (a, b, pin) => `Wired ${a.id} to ${STRINGS.pin(b, pin)} of ${b.id}.`,
    wireRejected: () => "Those pins cannot be joined. Wires run from an output pin to an input pin.",
    wireCancelled: () => "Wiring cancelled.",
    unwired: (a, b) => `Deleted the wire from ${a.id} to ${b.id}.`,
    unwiredInputs: (p, n) => `Removed ${n} wire${n === 1 ? "" : "s"} into ${p.id}.`,
    playing: (n) => `Running at ${STRINGS.rateLong(n)}.`,
    paused: (t) => `Paused at tick ${t}. Step runs one tick at a time.`,
    stepped: (t) => `Tick ${t}. Every gate read the previous tick's wires, then all outputs changed together.`,
    speed: (n) => `Tick speed ${STRINGS.rateLong(n)}.`,
    preset: (p) => `Loaded the ${p.name} demo. ${p.hint}`,
    exported: (n) => `Exported the board as ${n}.`,
    imported: (name, parts, wires) => `Imported ${name}: ${parts} part${parts === 1 ? "" : "s"} and ${wires} wire${wires === 1 ? "" : "s"}.`,
    importFailed: (name, why, at) => `${name} was not imported: ${STRINGS.importErrors[why](at)} The board is unchanged.`,
    undone: () => "Undid the last edit.",
    redone: () => "Redid the edit.",
    noUndo: () => "Nothing to undo.",
    noRedo: () => "Nothing to redo.",
    cleared: (n) => `Cleared the board (${n} part${n === 1 ? "" : "s"}). Undo brings it back.`,
    firstVisit: (p) => `This is the ${p.name} demo, ready to run. ${p.hint} Clear board starts from scratch.`,
    restored: (parts) => `Restored your last board from this browser (${parts} part${parts === 1 ? "" : "s"}).`,
  },
  saved: "Auto-saved in this browser.",
  notSaved: "Auto-save is off: this browser blocks storage. Export JSON to keep your board.",
  importErrors: {
    json: () => "it is not valid JSON.",
    format: () => "it is not a GateCraft circuit file.",
    version: (v) => `it uses format version ${v}, and this bench reads version 1.`,
    id: (at) => `${at || "an entry"} has a missing or repeated id.`,
    type: (at) => `${at} is not a known part type.`,
    place: (at) => `${at} sits off the board.`,
    bit: (at) => `${at} has a signal value other than 0 or 1.`,
    label: (at) => `${at} has a label that is too long.`,
    overlap: (at) => `${at} overlaps another part.`,
    wire: (at) => `${at} joins pins that do not exist.`,
    driven: (at) => `${at} feeds an input that already has a wire.`,
    size: () => "the file is too large for a circuit.",
    read: () => "the file could not be read.",
  },
};

const root = $("#board");
const status = $("#status");
const deleteBtn = $("#delete");
const empty = $("#empty");
const circuit = createCircuit();
const board = createBoard(root, circuit, (part, state) => STRINGS.partLabel(part, state));

const say = (key, ...args) => { status.textContent = STRINGS.say[key](...args); };
const interact = createInteract(root, board, circuit, {
  say,
  onSelect: (id) => { deleteBtn.disabled = !id; },
  onDragEnd: () => history.commit(),
});

// Undo / redo (buttons, Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z) and Clear board. Every edit, demo load and import is one step.
const undoBtn = $("#undo"), redoBtn = $("#redo"), clearBtn = $("#clear");
const history = createHistory(circuit, {
  busy: () => interact.dragging,
  onChange: () => { undoBtn.disabled = !history.canUndo; redoBtn.disabled = !history.canRedo; },
});
function travel(back) {
  interact.cancelWire();
  if (!(back ? history.undo() : history.redo())) return say(back ? "noUndo" : "noRedo");
  interact.select(circuit.parts.has(interact.selected) ? interact.selected : null);
  board.paint();
  say(back ? "undone" : "redone");
}
undoBtn.addEventListener("click", () => travel(true));
redoBtn.addEventListener("click", () => travel(false));
clearBtn.addEventListener("click", () => {
  const n = circuit.parts.size;
  if (!n) return;
  interact.cancelWire();
  interact.select(null);
  circuit.restore({ parts: [], wires: [] });
  say("cleared", n);
});
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.target.closest?.("input:not([type=range]), textarea, select")) return;
  const key = e.key.toLowerCase();
  if (key === "z") travel(!e.shiftKey);
  else if (key === "y") travel(false);
  else return;
  e.preventDefault();
});

const bin = $("#bin");
for (const type of Object.keys(PARTS)) {
  bin.append(el("button", { type: "button", class: "bin-part", "data-type": type, "aria-label": STRINGS.addLabel(type) },
    partIcon(type), el("span", {}, STRINGS.short[type])));
}
bin.addEventListener("click", (e) => {
  const btn = e.target.closest(".bin-part");
  if (!btn) return;
  const part = circuit.add(btn.dataset.type);
  if (!part) return say("full");
  say("added", part);
  interact.select(part.id);
});
deleteBtn.addEventListener("click", () => interact.removeSelected());

circuit.on(() => {
  empty.hidden = circuit.parts.size > 0;
  clearBtn.disabled = circuit.parts.size === 0;
  $("#count-parts").textContent = circuit.parts.size;
  $("#count-wires").textContent = circuit.wires.size;
});

// Simulation controls: Play/Pause, Step and the tick-speed slider drive the tick loop in js/loop.js.
const tickOut = $("#count-ticks");
const playBtn = $("#play"), stepBtn = $("#step"), speedIn = $("#speed"), speedOut = $("#speed-out");
// The timing diagram samples once per simulated tick (so it follows Pause and Step) and repaints once per frame.
const timing = createTiming($("#timing"), circuit, { name: (p) => (p.label || p.id).slice(0, 7) });
const loop = createLoop(circuit, (ticks, changed) => {
  if (changed) board.paint();
  tickOut.textContent = ticks;
  timing.paint();
}, () => timing.sample());
circuit.on(() => timing.paint());
addEventListener("resize", () => timing.paint());

function showPlaying() {
  playBtn.dataset.state = loop.playing ? "playing" : "paused";
  $("#play-label").textContent = loop.playing ? STRINGS.pause : STRINGS.play;
}
function togglePlay() {
  loop.playing ? loop.pause() : loop.play();
  showPlaying();
  loop.playing ? say("playing", CONFIG.speeds[loop.speed]) : say("paused", loop.ticks);
}
function stepOnce() {
  loop.step();
  showPlaying();
  say("stepped", loop.ticks);
}
function showSpeed(rate) {
  speedOut.textContent = STRINGS.rate(rate);
  speedIn.setAttribute("aria-valuetext", STRINGS.rateLong(rate));
}

speedIn.max = CONFIG.speeds.length - 1;
speedIn.value = CONFIG.speedIndex;
showSpeed(CONFIG.speeds[CONFIG.speedIndex]);
showPlaying();
playBtn.addEventListener("click", togglePlay);
stepBtn.addEventListener("click", stepOnce);
speedIn.addEventListener("input", () => showSpeed(loop.setSpeed(Number(speedIn.value))));
speedIn.addEventListener("change", () => say("speed", CONFIG.speeds[loop.speed]));

// Page-wide shortcuts. Typing into a field and keys meant for a focused part are left alone.
document.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.("input:not([type=range]), textarea, select")) return;
  const key = e.key.toLowerCase();
  if (key === "p" && !e.repeat) togglePlay();
  else if (key === "s") stepOnce();
  else return;
  e.preventDefault();
});

// Presets, JSON export / import and auto-save. Every load goes through parse()/check() in js/io.js first.
const saved = $("#saved");
let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saved.textContent = store.set(CONFIG.storageKey, toFile(circuit)) ? STRINGS.saved : STRINGS.notSaved;
}
circuit.on(() => { clearTimeout(saveTimer); saveTimer = setTimeout(save, CONFIG.autosaveMs); });
addEventListener("pagehide", save);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") save(); });

function load(data) {
  interact.cancelWire();
  interact.select(null);
  circuit.restore(data);
  board.paint();
  save();
}

$("#export").addEventListener("click", () => { download(circuit); say("exported", CONFIG.exportName); });
const fileIn = $("#import-file");
$("#import").addEventListener("click", () => fileIn.click());
fileIn.addEventListener("change", async () => {
  const file = fileIn.files[0];
  fileIn.value = "";
  if (!file) return;
  const result = await readFile(file);
  if (!result.ok) return say("importFailed", file.name, result.why, result.at);
  load(result.data);
  say("imported", file.name, circuit.parts.size, circuit.wires.size);
});

const presetBox = $("#presets");
const kept = parse(JSON.stringify(store.get(CONFIG.storageKey)));
const firstVisit = store.get(CONFIG.storageKey) == null && !new URLSearchParams(location.search).has(CONFIG.blankParam);
fetch(CONFIG.presets).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((list) => {
  for (const preset of list) {
    const result = parse(JSON.stringify(preset.circuit));
    if (!result.ok) continue;
    const btn = el("button", { type: "button", class: "line", "data-preset": preset.id }, partIcon(preset.icon), preset.button);
    btn.addEventListener("click", () => { load(result.data); say("preset", preset); });
    presetBox.append(btn);
    if (firstVisit && preset.id === CONFIG.firstVisitPreset && !circuit.parts.size) {
      load(result.data);
      history.reset();
      say("firstVisit", preset);
    }
  }
  presetBox.dataset.ready = "";
});

if (kept.ok && kept.data.parts.length) {
  circuit.restore(kept.data);
  say("restored", circuit.parts.size);
  saved.textContent = STRINGS.saved;
} else status.textContent = STRINGS.idle;
history.reset();
board.paint();
loop.start();
document.documentElement.dataset.ready = "";
