// Window geometry: where this window's viewport sits on the shared desktop, and which edges touch another window.
import { CONFIG } from "./config.js";

/**
 * Screen-space box of the viewport (not the outer window). The browser frame above the page (tabs, address bar)
 * is outerHeight − innerHeight (the pattern in the brief); side borders are split evenly. `at` ([x, y] from ?at=x,y) replaces the measured
 * origin, for screens where two windows cannot sit side by side and for the tests.
 */
export function windowBounds(win, at = null) {
  const chromeX = Math.max(0, (win.outerWidth - win.innerWidth) / 2);
  const chromeY = Math.max(0, win.outerHeight - win.innerHeight);
  return {
    x: at ? at[0] : win.screenX + chromeX,
    y: at ? at[1] : win.screenY + chromeY,
    width: win.innerWidth,
    height: win.innerHeight,
  };
}

export const localToScreen = (b, x, y) => ({ x: b.x + x, y: b.y + y });
export const screenToLocal = (b, sx, sy) => ({ x: sx - b.x, y: sy - b.y });

/** Reads ?at=x,y (screen position of this viewport); anything else returns null. */
export function parseAt(search) {
  const raw = new URLSearchParams(search).get("at");
  if (!raw) return null;
  const parts = raw.split(",").map(Number);
  return parts.length === 2 && parts.every(Number.isFinite) ? parts : null;
}

const overlap = (a0, a1, b0, b1) => [Math.max(a0, b0), Math.min(a1, b1)];

/**
 * For each side of `self`, the peers whose facing edge touches it, with the shared stretch of edge in LOCAL
 * coordinates: { right: [{ id, from, to }], left: […], top: […], bottom: […] }.
 */
export function edgeLinks(self, peers, tol = CONFIG.edgeTolerance) {
  const links = { left: [], right: [], top: [], bottom: [] };
  for (const [id, p] of peers) {
    const [y0, y1] = overlap(self.y, self.y + self.height, p.y, p.y + p.height);
    const [x0, x1] = overlap(self.x, self.x + self.width, p.x, p.x + p.width);
    if (y1 - y0 > 0) {
      if (Math.abs(p.x - (self.x + self.width)) <= tol) links.right.push({ id, from: y0 - self.y, to: y1 - self.y });
      if (Math.abs(p.x + p.width - self.x) <= tol) links.left.push({ id, from: y0 - self.y, to: y1 - self.y });
    }
    if (x1 - x0 > 0) {
      if (Math.abs(p.y - (self.y + self.height)) <= tol) links.bottom.push({ id, from: x0 - self.x, to: x1 - self.x });
      if (Math.abs(p.y + p.height - self.y) <= tol) links.top.push({ id, from: x0 - self.x, to: x1 - self.x });
    }
  }
  return links;
}

/** The peer behind `side` at local coordinate `along` (y for left/right, x for top/bottom), or null for a wall. */
export function portalAt(links, side, along) {
  const hit = links[side].find((l) => along >= l.from && along <= l.to);
  return hit ? hit.id : null;
}
