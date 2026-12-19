// Pointer input on the canvas: grab the ball and flick it, or click empty space to launch the ball toward that point.
import { CONFIG } from "./config.js";
import { clampSpeed } from "./physics.js";

export function createInput(canvas, { balls, onGrab, onThrow, onLaunch }) {
  let held = null;
  let samples = [];

  function down(e) {
    const r = CONFIG.ballRadius * CONFIG.grabRadius;
    const near = balls().find((b) => Math.hypot(b.x - e.clientX, b.y - e.clientY) <= Math.max(r, 44));
    if (!near) { onLaunch(e.clientX, e.clientY); return; }
    held = near;
    held.held = true;
    held.vx = held.vy = 0;
    samples = [[e.clientX, e.clientY, e.timeStamp]];
    try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone: the drag still works inside the canvas */ }
    onGrab(held);
  }

  function move(e) {
    if (!held) return;
    held.x = e.clientX;
    held.y = e.clientY;
    samples.push([e.clientX, e.clientY, e.timeStamp]);
    const cutoff = e.timeStamp - CONFIG.flickWindowMs;
    while (samples.length > 2 && samples[0][2] < cutoff) samples.shift();
  }

  function up(e) {
    if (!held) return;
    move(e);
    const [x0, y0, t0] = samples[0];
    const [x1, y1, t1] = samples[samples.length - 1];
    const dt = Math.max(t1 - t0, 1) / 1000;
    const [vx, vy] = clampSpeed((x1 - x0) / dt, (y1 - y0) / dt);
    held.held = false;
    onThrow(held, vx, vy);
    held = null;
    samples = [];
  }

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  return {
    destroy() {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    },
  };
}
