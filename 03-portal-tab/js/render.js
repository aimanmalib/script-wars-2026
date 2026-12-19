// Canvas drawing: a dot grid pinned to the SCREEN (so it lines up across windows), ball trails, balls, outgoing ghosts.
import { CONFIG } from "./config.js";

export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0, dpr = 1, colors = {};

  function readColors() {
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    colors = { dot: v("--pt-dot"), ball: v("--pt-ball"), core: v("--pt-ball-core"), trail: v("--pt-trail") };
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function grid(bounds) {
    const step = CONFIG.gridStep;
    // First dot at the next multiple of `step` in screen space, converted to local coordinates.
    const ox = ((-bounds.x % step) + step) % step;
    const oy = ((-bounds.y % step) + step) % step;
    ctx.fillStyle = colors.dot;
    for (let y = oy; y < h; y += step) for (let x = ox; x < w; x += step) ctx.fillRect(x - 1, y - 1, 2, 2);
  }

  function ball(b, alpha = 1) {
    const r = CONFIG.ballRadius;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colors.ball;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.core;
    ctx.beginPath();
    ctx.arc(b.x - r * 0.32, b.y - r * 0.32, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function trail(b) {
    const n = b.trail.length;
    if (n < 2) return;
    ctx.strokeStyle = colors.trail;
    ctx.lineCap = "round";
    for (let i = 1; i < n; i++) {
      ctx.globalAlpha = (i / n) * 0.55;
      ctx.lineWidth = CONFIG.ballRadius * 2 * (i / n) * 0.8;
      ctx.beginPath();
      ctx.moveTo(b.trail[i - 1][0], b.trail[i - 1][1]);
      ctx.lineTo(b.trail[i][0], b.trail[i][1]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  return {
    resize,
    readColors,
    draw(bounds, balls, ghosts) {
      ctx.clearRect(0, 0, w, h);
      grid(bounds);
      for (const b of balls) trail(b);
      for (const g of ghosts) ball(g);
      for (const b of balls) ball(b);
    },
  };
}
