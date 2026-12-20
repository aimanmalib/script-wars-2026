// PixelReplay: wires the grid, the undo/redo history, the replay log, persistence and the toolbar together.
import { $, $$, el, store, announce } from "../shared/dom.js";
import { CONFIG } from "./js/config.js";
import { beginStroke, createHistory, checkSaved } from "./js/history.js";
import { createGrid } from "./js/grid.js";
import { createReplay } from "./js/replay.js";
import { floodFill, toPng, download } from "./js/fill.js";
import { roving, renderTape } from "./js/ui.js";

const STRINGS = {
  cell: (i, col) => `Row ${Math.floor(i / CONFIG.size) + 1}, column ${(i % CONFIG.size) + 1}, ${col || "empty"}`,
  swatch: (col) => `Colour ${col}`,
  speed: (s) => `${s}×`,
  speedLabel: (s) => `Replay at ${s} times speed`,
  tools: { paint: "Brush", erase: "Eraser", fill: "Bucket" },
  did: { paint: (n) => `Painted ${n} ${n === 1 ? "cell" : "cells"}.`, erase: (n) => `Erased ${n} ${n === 1 ? "cell" : "cells"}.`,
    fill: (n) => `Filled ${n} ${n === 1 ? "cell" : "cells"}.`, clear: (n) => `Cleared ${n} cells. Undo brings them back.` },
  undone: (a) => `Undid: ${STRINGS.kindName[a.kind]} of ${a.changes.length} ${a.changes.length === 1 ? "cell" : "cells"}.`,
  redone: (a) => `Redid: ${STRINGS.kindName[a.kind]} of ${a.changes.length} ${a.changes.length === 1 ? "cell" : "cells"}.`,
  kindName: { paint: "paint", erase: "erase", fill: "fill", clear: "clear", merged: "earlier actions" },
  nothingUndo: "Nothing to undo.",
  nothingRedo: "Nothing to redo.",
  tape: (n) => (n ? `Time-lapse: ${n} recorded ${n === 1 ? "action" : "actions"}` : "Time-lapse: nothing recorded yet"),
  progress: (n, total, s) => `Action ${n} of ${total} · ${s}×`,
  replayStart: (n, s) => `Replaying ${n} actions at ${s}× from a blank grid. Editing is locked until it ends.`,
  replayDone: "Replay finished. The grid is yours again.",
  replayStopped: "Replay stopped. The grid shows your artwork again.",
  locked: "Editing is locked while the replay runs. Press Stop to take over.",
  badge: "Replay",
  emptyLog: "Paint something first: the replay redraws what you paint.",
  clear: "Clear board",
  clearArm: "Press again to clear",
  alreadyEmpty: "The board is already empty.",
  restored: (n) => `Restored your artwork: ${n} painted ${n === 1 ? "cell" : "cells"}.`,
  badSave: "The saved artwork could not be read, so the board starts blank.",
  noSave: "This browser is not saving (private mode or storage full). Your artwork stays until you leave.",
  exported: (name) => `Saved ${name}.`,
  exportEmpty: "Paint something first: an empty board makes an empty PNG.",
  exportFailed: "This browser could not draw the PNG.",
  start: "Pick a colour and drag across the grid.",
};

const N = CONFIG.size * CONFIG.size;
const raw = store.get(CONFIG.key, null);
const saved = raw ? checkSaved(raw, N) : null;
const cells = saved ? saved.cells.slice() : new Array(N).fill(null);
const history = createHistory(CONFIG, saved || {});
const prefs = {
  tool: ["paint", "erase", "fill"].includes(raw?.tool) ? raw.tool : "paint",
  color: /^#[0-9a-f]{6}$/.test(raw?.color) ? raw.color : CONFIG.initialColor,
  speed: CONFIG.replay.speeds.includes(raw?.speed) ? raw.speed : CONFIG.replay.speeds[0],
};
let stroke = null;
let clearArmed = 0;

const studio = $("#studio");
const status = (msg) => { $("#status").textContent = msg; };

/* ---------- grid ---------- */
const grid = createGrid($("#board"), {
  size: CONFIG.size,
  onStart(i) {
    if (replay.running) { status(STRINGS.locked); return false; }
    if (prefs.tool === "fill") { commit(fillAction(i)); return false; }
    stroke = beginStroke(prefs.tool, prefs.tool === "erase" ? null : prefs.color);
    touch(i);
    return true;
  },
  onEnter: (i) => { if (stroke && !replay.running) touch(i); },
  onEnd() {
    const action = stroke && stroke.finish();
    stroke = null;
    if (action) commit(action, true);
  },
  onKeyPaint(i) {
    if (replay.running) { status(STRINGS.locked); return; }
    if (prefs.tool === "fill") { commit(fillAction(i)); return; }
    const s = beginStroke(prefs.tool, prefs.tool === "erase" ? null : prefs.color);
    s.touch(i, cells[i], s.color);
    commit(s.finish());
  },
});

/** Paints one cell of the open stroke straight away; the stroke remembers only the first colour it found there. */
function touch(i) {
  if (stroke.touch(i, cells[i], stroke.color)) setCell(i, stroke.color);
}

function fillAction(i) {
  const changes = floodFill(cells, CONFIG.size, i, prefs.color);
  return changes.length ? { kind: "fill", color: prefs.color, changes } : null;
}

function setCell(i, col) {
  cells[i] = col;
  grid.paint(i, col, STRINGS.cell(i, col));
}

/** Records a finished action; `painted` = its cells are already on screen (a drag paints as it goes). */
function commit(action, painted = false) {
  if (!action) return;
  if (!painted) for (const [i, , to] of action.changes) setCell(i, to);
  history.record(action);
  status(STRINGS.did[action.kind](action.changes.length));
  changed();
}

/** Undo puts back each change's "from" colour, redo its "to" colour; both refuse during a stroke or a replay. */
function step(dir) {
  if (replay.running || grid.drawing) return;
  const a = dir === "undo" ? history.undo() : history.redo();
  if (!a) { status(dir === "undo" ? STRINGS.nothingUndo : STRINGS.nothingRedo); return; }
  for (const [i, from, to] of a.changes) setCell(i, dir === "undo" ? from : to);
  status((dir === "undo" ? STRINGS.undone : STRINGS.redone)(a));
  changed();
}
const undo = () => step("undo");
const redo = () => step("redo");

/* ---------- replay ---------- */
const replay = createReplay(CONFIG.replay, {
  speed: () => prefs.speed,
  onStart() {
    studio.dataset.replaying = "true";
    for (let i = 0; i < N; i++) grid.paint(i, null, STRINGS.cell(i, null));
    $("#replay-badge").textContent = STRINGS.badge;
    syncControls();
  },
  onEntry(n, total) {
    $("#progress").textContent = STRINGS.progress(n + 1, total, prefs.speed);
    $("#progress").dataset.entry = String(n + 1);
    $$("#tape li").forEach((li, k) => { li.dataset.state = k < n ? "done" : k === n ? "now" : ""; });
  },
  onCell: (i, col) => grid.paint(i, col, STRINGS.cell(i, col)),
  onEnd(finished) {
    studio.dataset.replaying = "false";
    for (let i = 0; i < N; i++) setCell(i, cells[i]);   // the board always comes back to the real artwork
    $("#progress").textContent = "";
    delete $("#progress").dataset.entry;
    $$("#tape li").forEach((li) => { li.dataset.state = ""; });
    status(finished ? STRINGS.replayDone : STRINGS.replayStopped);
    announce(finished ? STRINGS.replayDone : STRINGS.replayStopped);
    syncControls();
  },
});

function toggleReplay() {
  if (replay.running) { replay.stop(); return; }
  if (grid.drawing) return;
  if (!history.log.length) { status(STRINGS.emptyLog); return; }
  replay.start(history.log);
  status(STRINGS.replayStart(history.log.length, prefs.speed));
}

/* ---------- board actions ---------- */
function clearBoard() {
  const btn = $("#clear");
  if (replay.running) replay.stop();      // Clear during a replay stops it first, then clears the real board
  if (!cells.some(Boolean)) { status(STRINGS.alreadyEmpty); return; }
  if (!clearArmed) {
    btn.dataset.armed = "";
    $("#clear-label").textContent = STRINGS.clearArm;
    clearArmed = setTimeout(disarmClear, CONFIG.clearConfirmMs);
    return;
  }
  disarmClear();
  commit({ kind: "clear", color: null, changes: cells.flatMap((c, i) => (c ? [[i, c, null]] : [])) });
}

function disarmClear() {
  clearTimeout(clearArmed);
  clearArmed = 0;
  delete $("#clear").dataset.armed;
  $("#clear-label").textContent = STRINGS.clear;
}

async function exportPng() {
  if (!cells.some(Boolean)) { status(STRINGS.exportEmpty); return; }
  try {
    download(await toPng(cells, CONFIG.size, CONFIG.export.scale), CONFIG.export.name);
    status(STRINGS.exported(CONFIG.export.name));
  } catch {
    status(STRINGS.exportFailed);
  }
}

/* ---------- toolbar ---------- */
function setTool(tool) {
  prefs.tool = tool;
  $$(".tool").forEach((b) => { b.setAttribute("aria-checked", String(b.dataset.tool === tool)); b.tabIndex = b.dataset.tool === tool ? 0 : -1; });
  studio.dataset.tool = tool;
  save();
}

function setColor(col, picked = true) {
  prefs.color = col;
  $("#picker").value = col;
  $("#current").style.backgroundColor = col;
  $$(".swatch").forEach((b) => { const on = b.dataset.color === col; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
  if (!$$(".swatch").some((b) => b.dataset.color === col)) $(".swatch").tabIndex = 0;
  if (picked && prefs.tool === "erase") setTool("paint");   // choosing a colour means you want to paint
  save();
}

function setSpeed(s) {
  prefs.speed = s;
  $$("#speeds input").forEach((r) => { r.checked = Number(r.value) === s; });
  save();
}

function syncControls() {
  const busy = replay.running;
  $("#undo").disabled = busy || !history.undoSize;
  $("#redo").disabled = busy || !history.redoSize;
  $("#undo-count").textContent = history.undoSize || "";
  $("#redo-count").textContent = history.redoSize || "";
  $("#undo").dataset.count = String(history.undoSize);
  $("#redo").dataset.count = String(history.redoSize);
  $("#export").disabled = busy;
  $$(".tool, .swatch, #picker").forEach((b) => { b.disabled = busy; });
  $("#replay").disabled = !busy && !history.log.length;
  $("#replay").setAttribute("aria-pressed", String(busy));
  $("#board").setAttribute("aria-disabled", String(busy));
}

function drawTape() {
  $("#tape-title").textContent = STRINGS.tape(history.log.length);
  renderTape($("#tape"), history.log, history.merges);
}

/* ---------- persistence ---------- */
let saveTimer = 0;
let warnedSave = false;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, CONFIG.saveDelayMs);
}
function saveNow() {
  clearTimeout(saveTimer);
  const ok = store.set(CONFIG.key, { v: 1, cells, ...history.snapshot(), ...prefs });
  if (!ok && !warnedSave) { warnedSave = true; status(STRINGS.noSave); }
}

function changed() {
  syncControls();
  drawTape();
  save();
}

/* ---------- start ---------- */
function init() {
  $("#palette").append(...CONFIG.palette.map((col) => {
    const b = el("button", { type: "button", class: "swatch", role: "radio", "data-color": col, "aria-label": STRINGS.swatch(col), title: col });
    b.style.setProperty("--sw", col);
    return b;
  }));
  $("#speeds").append(...CONFIG.replay.speeds.map((s) => el("label", { class: "speed" },
    el("input", { type: "radio", name: "speed", value: String(s), "aria-label": STRINGS.speedLabel(s) }), el("span", {}, STRINGS.speed(s)))));
  $("#speeds").addEventListener("change", (e) => setSpeed(Number(e.target.value)));
  roving($(".tools"), (b) => { if (!b.disabled) setTool(b.dataset.tool); });
  roving($("#palette"), (b) => { if (!b.disabled) setColor(b.dataset.color); });
  $("#picker").addEventListener("input", (e) => setColor(e.target.value.toLowerCase()));
  $("#undo").addEventListener("click", undo);
  $("#redo").addEventListener("click", redo);
  $("#replay").addEventListener("click", toggleReplay);
  $("#clear").addEventListener("click", clearBoard);
  $("#export").addEventListener("click", exportPng);

  document.addEventListener("keydown", (e) => {
    if (e.target.matches?.("input[type=color]") && !(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (e.altKey) return;
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); } else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
      return;
    }
    if (e.altKey || e.target.closest?.(".speeds")) return;
    const tool = { b: "paint", e: "erase", f: "fill" }[k];
    if (tool && !replay.running) setTool(tool);
    else if (k === "r" && !e.repeat) toggleReplay();
  });
  addEventListener("pagehide", saveNow);
  document.addEventListener("visibilitychange", () => { if (document.hidden) saveNow(); });

  for (let i = 0; i < N; i++) setCell(i, cells[i]);
  setColor(prefs.color, false);
  setTool(prefs.tool);
  setSpeed(prefs.speed);
  syncControls();
  drawTape();
  const painted = cells.filter(Boolean).length;
  status(raw && !saved ? STRINGS.badSave : painted ? STRINGS.restored(painted) : STRINGS.start);
  document.documentElement.dataset.ready = "";
}

init();
