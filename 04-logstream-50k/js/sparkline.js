// Live error-rate sparkline on a canvas: errors per second for the last CONFIG.sparkSeconds seconds.
import { CONFIG } from "./config.js";

export function createSparkline(canvas, config = CONFIG) {
  const buckets = new Array(config.sparkSeconds).fill(0);
  let currentSecond = Math.floor(Date.now() / 1000);
  const ctx = canvas.getContext("2d");

  function roll(now = Date.now()) {
    const sec = Math.floor(now / 1000);
    const steps = Math.min(buckets.length, sec - currentSecond);
    for (let i = 0; i < steps; i++) { buckets.shift(); buckets.push(0); }
    currentSecond = sec;
  }

  function draw() {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const css = getComputedStyle(canvas);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const max = Math.max(4, ...buckets);
    const step = w / (buckets.length - 1);
    const y = (v) => h - 2 - (v / max) * (h - 4);
    ctx.beginPath();
    buckets.forEach((v, i) => (i ? ctx.lineTo(i * step, y(v)) : ctx.moveTo(0, y(v))));
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
    ctx.fillStyle = css.getPropertyValue("--spark-fill").trim() || "transparent";
    ctx.fill();
    ctx.beginPath();
    buckets.forEach((v, i) => (i ? ctx.lineTo(i * step, y(v)) : ctx.moveTo(0, y(v))));
    ctx.strokeStyle = css.getPropertyValue("--spark-line").trim() || "currentColor";
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    ctx.stroke();
  }

  return {
    /** Counts the ERROR logs in a live batch. */
    add(logs) { roll(); for (const l of logs) if (l.level === "ERROR") buckets[buckets.length - 1]++; },
    tick() { roll(); draw(); },
    get lastSecond() { return buckets[buckets.length - 2]; },
    get total() { return buckets.reduce((a, b) => a + b, 0); },
  };
}
