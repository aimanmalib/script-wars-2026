// Moving a ball from one window to another, exactly once.
//
// The frame the ball's centre crosses a portal edge, the sender removes it from its own list and keeps only a
// "ghost" (drawing, no physics), so no later frame can detect the crossing again. The handoff message carries a
// ball id + hop number; the receiver drops any id:hop it has already seen and confirms with an ack. A handoff
// nobody confirms (the peer closed mid-flight) comes back into the sender as a bounce.
import { CONFIG } from "./config.js";
import { localToScreen } from "./geometry.js";
import { ENTRY, makeBall } from "./physics.js";

const OVERSHOOT = {
  right: (b, w) => b.x - w, left: (b) => -b.x,
  bottom: (b, w, h) => b.y - h, top: (b) => -b.y,
};

export function createHandoff({ send, bounds, size, onArrive, onReturn }) {
  const outgoing = new Map(); // "id:hop" → { ghost, side, sent, acked }
  const seen = [];

  function leave(ball, side, peer) {
    const [w, h] = size();
    const s = localToScreen(bounds(), ball.x, ball.y);
    const msg = { t: "handoff", to: peer, side, id: ball.id, hop: ball.hop, sx: s.x, sy: s.y,
      over: OVERSHOOT[side](ball, w, h), vx: ball.vx, vy: ball.vy };
    outgoing.set(`${ball.id}:${ball.hop}`, { ghost: ball, side, sent: performance.now(), acked: false });
    send(msg);
    return msg;
  }

  function receive(msg) {
    const key = `${msg.id}:${msg.hop}`;
    if (seen.includes(key)) return null; // a repeated message never spawns a second ball
    seen.push(key);
    if (seen.length > CONFIG.seenHandoffs) seen.shift();
    const b = bounds();
    const [w, h] = size();
    const entry = ENTRY[msg.side];
    let x = msg.sx - b.x, y = msg.sy - b.y; // shared screen point → this window's local point
    if (entry === "left") x = msg.over;
    if (entry === "right") x = w - msg.over;
    if (entry === "top") y = msg.over;
    if (entry === "bottom") y = h - msg.over;
    const ball = makeBall(x, y, msg.vx, msg.vy, msg.id, msg.hop + 1);
    send({ t: "ack", to: msg.from, id: msg.id, hop: msg.hop });
    onArrive(ball, entry);
    return ball;
  }

  function ack(msg) {
    const out = outgoing.get(`${msg.id}:${msg.hop}`);
    if (out) out.acked = true;
  }

  function tick(dtMs) {
    const [w, h] = size();
    const r = CONFIG.ballRadius;
    const now = performance.now();
    for (const [key, out] of outgoing) {
      const g = out.ghost;
      g.x += (g.vx * dtMs) / 1000;
      g.y += (g.vy * dtMs) / 1000;
      const gone = g.x < -r || g.x > w + r || g.y < -r || g.y > h + r;
      if (out.acked && (gone || now - out.sent > CONFIG.ghostMaxMs)) outgoing.delete(key);
      else if (!out.acked && now - out.sent > CONFIG.ackTimeoutMs) {
        outgoing.delete(key);
        g.x = Math.min(Math.max(g.x, r), w - r);
        g.y = Math.min(Math.max(g.y, r), h - r);
        if (out.side === "left" || out.side === "right") g.vx = -g.vx; else g.vy = -g.vy;
        g.trail = [];
        onReturn(g);
      }
    }
  }

  return {
    leave, receive, ack, tick,
    ghosts: () => [...outgoing.values()].map((o) => o.ghost),
    pending: () => outgoing.size,
    clear: () => outgoing.clear(),
  };
}
