// PortalTab: wires geometry, peers, physics, handoff, input and drawing together, and owns the HUD.
import { $, $$, announce, reducedMotion } from "../shared/dom.js";
import { CONFIG } from "./js/config.js";
import { edgeLinks, parseAt, windowBounds } from "./js/geometry.js";
import { clampSpeed, makeBall, spawnVelocity, stepBall } from "./js/physics.js";
import { createPeers } from "./js/peers.js";
import { createHandoff } from "./js/handoff.js";
import { createInput } from "./js/input.js";
import { createRenderer } from "./js/render.js";

const STRINGS = {
  alone: "Alone. Open this page in a second window beside this one.",
  connected: (n) => `Connected to ${n} other ${n === 1 ? "window" : "windows"}`,
  noTouch: (n) => `Connected to ${n} other ${n === 1 ? "window" : "windows"}, but no edge touches. Move them side by side.`,
  sides: { left: "Left", right: "Right", top: "Top", bottom: "Bottom" },
  none: "None, every edge is a wall",
  here: (n) => (n === 1 ? "Here" : `${n} here`),
  away: "In another window",
  missing: "None yet. Press Reset / Spawn Ball.",
  joined: "Another window connected.",
  left: "A window closed. Its edge is a wall again.",
  arrived: (side) => `The ball came in through the ${side.toLowerCase()} edge.`,
  spawned: "New ball in this window.",
  popupBlocked: "The browser blocked the new window. Allow pop-ups for this page, or open it again yourself.",
};

const id = crypto.randomUUID ? crypto.randomUUID() : `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const at = parseAt(location.search);
const canvas = $("#stage");
const renderer = createRenderer(canvas);
let bounds = windowBounds(window, at);
let links = edgeLinks(bounds, new Map());
let balls = [];
let running = true;
let last = performance.now();
let frame = 0;
let raf = 0;

const peers = createPeers({
  id,
  bounds: () => bounds,
  balls: () => balls.length,
  onChange: (_map, joined, gone) => { relink(); if (joined) announce(STRINGS.joined); if (gone) announce(STRINGS.left); },
  onMessage,
});
const handoff = createHandoff({
  send: peers.send,
  bounds: () => bounds,
  size: () => [window.innerWidth, window.innerHeight],
  onArrive: (b, entry) => { balls.push(b); hud(); announce(STRINGS.arrived(STRINGS.sides[entry])); },
  onReturn: (b) => { balls.push(b); hud(); },
});
const input = createInput(canvas, {
  balls: () => balls,
  onGrab: () => canvas.focus({ preventScroll: true }),
  onThrow: (b, vx, vy) => { b.vx = vx; b.vy = vy; },
  onLaunch: (x, y) => launchToward(x, y),
});

function onMessage(msg) {
  if (msg.t === "handoff") handoff.receive(msg);
  else if (msg.t === "ack") handoff.ack(msg);
  else if (msg.t === "reset") { balls = []; handoff.clear(); hud(); }
  else if (msg.t === "bye" && msg.adopt === id) for (let i = 0; i < msg.count; i++) spawn(false);
}

// --- geometry -----------------------------------------------------------------------------------------------------
function relink() {
  links = edgeLinks(bounds, new Map([...peers.peers].map(([k, p]) => [k, p.bounds])));
  for (const el of $$(".edge")) {
    const open = links[el.dataset.side];
    el.dataset.state = open.length ? "portal" : "wall";
    if (open.length) {
      const from = Math.min(...open.map((l) => l.from));
      el.style.setProperty("--from", `${from}px`);
      el.style.setProperty("--len", `${Math.max(...open.map((l) => l.to)) - from}px`);
    }
  }
  hud();
}

function measure() {
  const next = windowBounds(window, at);
  if (next.x === bounds.x && next.y === bounds.y && next.width === bounds.width && next.height === bounds.height) return;
  bounds = next;
  renderer.resize();
  relink();
  peers.beat();
}

// --- balls --------------------------------------------------------------------------------------------------------
function spawn(say = true) {
  const [vx, vy] = spawnVelocity();
  balls.push(makeBall(window.innerWidth / 2, window.innerHeight / 2, vx, vy));
  peers.beat(); // peers learn at once that the ball exists, so a window opening now does not spawn a second one
  hud();
  if (say) announce(STRINGS.spawned);
}

function reset() {
  peers.send({ t: "reset" });
  balls = [];
  handoff.clear();
  spawn();
}

function setVelocity(vx, vy) {
  if (balls[0]) [balls[0].vx, balls[0].vy] = clampSpeed(vx, vy);
}
const launchToward = (x, y) => balls[0] && setVelocity((x - balls[0].x) * CONFIG.launchGain, (y - balls[0].y) * CONFIG.launchGain);
const push = (dx, dy) => balls[0] && setVelocity(balls[0].vx + dx * CONFIG.pushSpeed, balls[0].vy + dy * CONFIG.pushSpeed);

// --- loop ---------------------------------------------------------------------------------------------------------
function tick(now) {
  if (!running) return;
  const dt = now - last;
  last = now;
  if (++frame % CONFIG.measureEveryFrames === 0) measure(); // windows can move without a resize event
  const trailLen = reducedMotion() ? 0 : CONFIG.trailLength;
  for (const b of [...balls]) {
    if (b.held) { b.trail = []; continue; }
    const crossed = stepBall(b, dt, window.innerWidth, window.innerHeight, links);
    if (crossed) {
      balls = balls.filter((x) => x !== b); // removed in the crossing frame, so it cannot be sent twice
      b.trail = [];
      handoff.leave(b, crossed.side, crossed.peer);
      hud();
      continue;
    }
    b.trail.push([b.x, b.y]);
    while (b.trail.length > trailLen) b.trail.shift();
  }
  handoff.tick(dt);
  renderer.draw(bounds, balls, handoff.ghosts());
  raf = requestAnimationFrame(tick);
}

// --- HUD ----------------------------------------------------------------------------------------------------------
let hudKey = "";
function hud() {
  const n = peers.peers.size;
  const open = Object.keys(links).filter((s) => links[s].length);
  const elsewhere = [...peers.peers.values()].some((p) => p.balls > 0) || handoff.pending() > 0;
  const where = balls.length ? STRINGS.here(balls.length) : elsewhere ? STRINGS.away : STRINGS.missing;
  const status = n === 0 ? STRINGS.alone : open.length ? STRINGS.connected(n) : STRINGS.noTouch(n);
  const key = `${n}|${open}|${where}|${status}`;
  if (key === hudKey) return;
  hudKey = key;
  $("#status").dataset.peers = String(n);
  $("#status").dataset.linked = String(open.length > 0);
  $("#status-text").textContent = status;
  $("#edges").textContent = open.length ? open.map((s) => STRINGS.sides[s]).join(", ") : STRINGS.none;
  $("#ball-where").textContent = where;
}

// --- events -------------------------------------------------------------------------------------------------------
const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
function onKey(e) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.repeat && e.key.toLowerCase() === "r") return;
  if (e.key.toLowerCase() === "r") { reset(); e.preventDefault(); return; }
  if (e.target !== canvas) return;
  if (KEYS[e.key]) { push(...KEYS[e.key]); e.preventDefault(); }
  else if (e.key === " ") { setVelocity(...spawnVelocity(CONFIG.spawnSpeed * CONFIG.spaceBoost)); e.preventDefault(); }
}

function openBeside() {
  const w = window.outerWidth, h = window.outerHeight;
  const opened = window.open(location.href, "_blank", `popup,width=${w},height=${h},left=${window.screenX + w},top=${window.screenY}`);
  if (!opened) announce(STRINGS.popupBlocked);
}

const scheme = matchMedia("(prefers-color-scheme: dark)");
const onScheme = () => renderer.readColors();
const onResize = () => measure();
const onReset = () => reset();
$("#reset").addEventListener("click", onReset);
$("#open-beside").addEventListener("click", openBeside);
document.addEventListener("keydown", onKey);
window.addEventListener("resize", onResize);
scheme.addEventListener("change", onScheme);

// Clean teardown: tell the peers at once (handing any ball here to one of them), then stop every timer and listener.
function teardown() {
  if (!running) return;
  running = false;
  cancelAnimationFrame(raf);
  const heirs = [...peers.peers.keys()].sort();
  peers.close(balls.length && heirs.length ? { adopt: heirs[0], count: balls.length } : {});
  input.destroy();
  $("#reset").removeEventListener("click", onReset);
  $("#open-beside").removeEventListener("click", openBeside);
  document.removeEventListener("keydown", onKey);
  window.removeEventListener("resize", onResize);
  scheme.removeEventListener("change", onScheme);
  balls = [];
  handoff.clear();
  document.documentElement.dataset.stopped = "";
}
window.addEventListener("beforeunload", teardown);
window.addEventListener("pagehide", teardown);
window.addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });

// Read-only view of the state plus two nudges, for the tests and for anyone curious in the devtools.
window.portalTab = {
  id,
  snapshot: () => ({ id, running, bounds, links, peers: [...peers.peers.keys()], ghosts: handoff.pending(),
    balls: balls.map(({ id: bid, hop, x, y, vx, vy, held }) => ({ id: bid, hop, x, y, vx, vy, held: !!held })) }),
  launch: setVelocity,
  place(x, y) { if (balls[0]) Object.assign(balls[0], { x, y, trail: [] }); },
};

renderer.resize();
renderer.readColors();
$("#win-id").textContent = id.slice(0, 8);
hud();
setTimeout(() => {
  const elsewhere = [...peers.peers.values()].some((p) => p.balls > 0);
  if (running && !balls.length && !elsewhere) spawn(false);
}, CONFIG.discoveryMs);
raf = requestAnimationFrame((t) => { last = t; tick(t); });
document.documentElement.dataset.ready = "";
