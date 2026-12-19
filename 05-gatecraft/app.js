// GateCraft entry: wires the circuit model, the SVG board, editing and the tick loop together. Text lives in STRINGS.
import { $, el } from "../shared/dom.js";
import { CONFIG, PARTS } from "./js/config.js";
import { createCircuit } from "./js/circuit.js";
import { createLoop } from "./js/loop.js";
import { createBoard } from "./js/board.js";
import { createInteract } from "./js/interact.js";
import { partIcon } from "./js/shapes.js";

const STRINGS = {
  names: { AND: "AND gate", OR: "OR gate", XOR: "XOR gate", NOT: "NOT gate", NAND: "NAND gate", NOR: "NOR gate", INPUT: "Toggle input", LED: "LED output" },
  short: { AND: "AND", OR: "OR", XOR: "XOR", NOT: "NOT", NAND: "NAND", NOR: "NOR", INPUT: "Toggle", LED: "LED" },
  play: "Play",
  pause: "Pause",
  rate: (n) => `${n} tick${n === 1 ? "" : "s"}/s`,
  rateLong: (n) => `${n} tick${n === 1 ? "" : "s"} per second`,
  addLabel: (type) => `Add ${STRINGS.names[type]}`,
  level: (v) => (v === "1" || v === 1 ? "high" : "low"),
  pin: (part, pin) => (PARTS[part.type].inputs > 1 ? `input ${pin + 1}` : "its input"),
  partLabel: (part, state) => `${STRINGS.names[part.type]} ${part.id}, column ${part.x + 1}, row ${part.y + 1}, ${STRINGS.level(state)}`,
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
  $("#count-parts").textContent = circuit.parts.size;
  $("#count-wires").textContent = circuit.wires.size;
});

// Simulation controls: Play/Pause, Step and the tick-speed slider drive the tick loop in js/loop.js.
const tickOut = $("#count-ticks");
const playBtn = $("#play"), stepBtn = $("#step"), speedIn = $("#speed"), speedOut = $("#speed-out");
const loop = createLoop(circuit, (ticks, changed) => {
  if (changed) board.paint();
  tickOut.textContent = ticks;
});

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

status.textContent = STRINGS.idle;
board.paint();
loop.start();
document.documentElement.dataset.ready = "";
