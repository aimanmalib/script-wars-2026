// The 16 x 16 DOM grid. All pointer and key listeners sit on the grid container (event delegation):
// no listener is attached to any of the 256 cells.

/**
 * createGrid(root, { size, label, onStart, onEnter, onEnd, onKeyPaint })
 * onStart(i) on pointerdown, onEnter(i) for every cell the pointer crosses (gaps filled in on fast drags),
 * onEnd() on pointerup / pointercancel anywhere on the page, onKeyPaint(i) for Enter or Space on a focused cell.
 */
export function createGrid(root, opts) {
  const { size } = opts;
  const cells = [];
  for (let y = 0; y < size; y++) {
    const row = document.createElement("div");
    row.setAttribute("role", "row");
    row.className = "row";
    for (let x = 0; x < size; x++) {
      const c = document.createElement("div");
      c.className = "cell";
      c.setAttribute("role", "gridcell");
      c.dataset.i = String(y * size + x);
      c.tabIndex = -1;
      cells.push(c);
      row.append(c);
    }
    root.append(row);
  }
  let focusIndex = 0;
  cells[0].tabIndex = 0;

  let drawing = false;
  let last = -1;
  let pointerId = null;

  const indexAt = (x, y) => {
    const hit = document.elementFromPoint(x, y);
    const cell = hit && hit.closest && hit.closest(".cell");
    return cell && root.contains(cell) ? Number(cell.dataset.i) : -1;
  };

  /** Cells on the straight line between two cells (Bresenham), so a quick flick leaves no holes. */
  function line(a, b) {
    let x0 = a % size, y0 = (a - x0) / size;
    const x1 = b % size, y1 = (b - x1) / size;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    const out = [];
    for (;;) {
      out.push(y0 * size + x0);
      if (x0 === x1 && y0 === y1) return out;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function end() {
    if (!drawing) return;
    drawing = false;
    pointerId = null;
    last = -1;
    opts.onEnd();
  }

  root.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || drawing) return;
    const i = indexAt(e.clientX, e.clientY);
    if (i < 0 || opts.onStart(i) === false) return;
    e.preventDefault();
    drawing = true;
    pointerId = e.pointerId;
    last = i;
    moveFocus(i, false);
  });
  root.addEventListener("pointermove", (e) => {
    if (!drawing || e.pointerId !== pointerId) return;
    const i = indexAt(e.clientX, e.clientY);
    if (i < 0 || i === last) return;           // outside the grid: keep the stroke open, paint nothing
    for (const j of last < 0 ? [i] : line(last, i).slice(1)) opts.onEnter(j);
    last = i;
  });
  // Leaving and re-entering mid-stroke does not draw a line across the gap.
  root.addEventListener("pointerleave", (e) => { if (drawing && e.pointerId === pointerId) last = -1; });
  // Released anywhere (even outside the grid or the window): the stroke ends exactly once.
  for (const type of ["pointerup", "pointercancel"]) {
    window.addEventListener(type, (e) => { if (e.pointerId === pointerId) end(); });
  }
  window.addEventListener("blur", end);

  function moveFocus(i, focus = true) {
    cells[focusIndex].tabIndex = -1;
    focusIndex = i;
    cells[i].tabIndex = 0;
    if (focus) cells[i].focus();
  }

  root.addEventListener("keydown", (e) => {
    const cell = e.target.closest(".cell");
    if (!cell) return;
    const i = Number(cell.dataset.i), x = i % size;
    const moves = { ArrowLeft: x > 0 ? i - 1 : i, ArrowRight: x < size - 1 ? i + 1 : i,
      ArrowUp: i >= size ? i - size : i, ArrowDown: i < size * (size - 1) ? i + size : i,
      Home: i - x, End: i - x + size - 1 };
    if (e.key in moves) { e.preventDefault(); moveFocus(moves[e.key]); return; }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); opts.onKeyPaint(i); }
  });

  return {
    cells,
    paint(i, color, label) {
      const c = cells[i];
      if (color) { c.style.backgroundColor = color; c.dataset.c = color; } else { c.style.removeProperty("background-color"); delete c.dataset.c; }
      c.setAttribute("aria-label", label);
    },
    get drawing() { return drawing; },
    cancel: end,
  };
}
