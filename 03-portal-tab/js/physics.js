// Ball motion: velocity in px/s times elapsed time, so speed is the same at 30, 60 or 120 frames a second.
import { CONFIG } from "./config.js";
import { portalAt } from "./geometry.js";

let counter = 0;
const shortId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${++counter}`).slice(0, 8);

export function makeBall(x, y, vx, vy, id = shortId(), hop = 0) {
  return { id, hop, x, y, vx, vy, trail: [] };
}

export function clampSpeed(vx, vy, max = CONFIG.maxSpeed) {
  const s = Math.hypot(vx, vy);
  return s > max ? [(vx / s) * max, (vy / s) * max] : [vx, vy];
}

/** Random direction at spawn speed. */
export function spawnVelocity(speed = CONFIG.spawnSpeed) {
  const a = Math.random() * Math.PI * 2;
  return [Math.cos(a) * speed, Math.sin(a) * speed];
}

/**
 * Advances one ball by `dtMs` inside a `width` × `height` viewport. Walls bounce; an edge stretch listed in `links`
 * is a portal: the ball passes through, and the step stops the moment its centre crosses the edge.
 * Returns { side, peer } on that crossing, otherwise null.
 */
export function stepBall(ball, dtMs, width, height, links) {
  const r = CONFIG.ballRadius;
  let left = Math.min(dtMs, CONFIG.maxFrameMs);
  while (left > 0) {
    const dt = Math.min(left, CONFIG.substepMs) / 1000;
    left -= CONFIG.substepMs;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const hit = edge(ball, "x", "vx", width, r, links, "left", "right", ball.y)
      || edge(ball, "y", "vy", height, r, links, "top", "bottom", ball.x);
    if (hit) return hit;
  }
  return null;
}

function edge(ball, pos, vel, size, r, links, lowSide, highSide, along) {
  if (ball[pos] + r >= size) {
    const peer = portalAt(links, highSide, along);
    if (peer) return ball[pos] >= size ? { side: highSide, peer } : null;
    ball[pos] = size - r;
    ball[vel] = -Math.abs(ball[vel]) * CONFIG.restitution;
  } else if (ball[pos] - r <= 0) {
    const peer = portalAt(links, lowSide, along);
    if (peer) return ball[pos] < 0 ? { side: lowSide, peer } : null;
    ball[pos] = r;
    ball[vel] = Math.abs(ball[vel]) * CONFIG.restitution;
  }
  return null;
}

/** Where a ball that left a peer through `side` (the peer's side) appears here, keeping how far it had travelled. */
export const ENTRY = { right: "left", left: "right", bottom: "top", top: "bottom" };
