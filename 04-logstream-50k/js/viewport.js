// Virtual viewport: a full-height spacer plus a fixed pool of at most CONFIG.maxRows .log-row nodes,
// moved with one transform and refilled with textContent on every scroll frame.
import { CONFIG } from "./config.js";
import { paintMatches } from "./search.js";

/** The brief's window formula, with the row count capped so the pool can never pass maxRows. */
export function getVisibleRange(scrollTop, viewportHeight, rowHeight, totalCount, overscan, maxRows) {
  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const visibleCount = Math.min(maxRows, Math.ceil(viewportHeight / rowHeight) + overscan * 2);
  const end = Math.min(totalCount, start + visibleCount);
  return { start, end, offsetY: start * rowHeight };
}

const pad = (n, w = 2) => String(n).padStart(w, "0");
const clock = (ts) => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`; };

/**
 * Pixels to move toward the latest log this frame. Time-based, so slow frames never let the stream outrun the
 * follow: a long frame, reduced motion or a gap over two screens jumps straight there.
 */
export function glideStep(gap, dtMs, viewportHeight, reduced, config = CONFIG) {
  if (gap <= 0.5) return 0;
  if (reduced || dtMs > config.glideSnapMs || gap > viewportHeight * 2) return gap;
  return Math.min(gap, Math.max(2, gap * (1 - Math.exp(-dtMs / config.glideTauMs))));
}

export function createViewport({ scroller, spacer, win, store, reducedMotion, onPin, onRender = () => {}, config = CONFIG }) {
  const H = config.rowHeight;
  const pool = [];
  let expected = -1;     // scrollTop we set ourselves; a scroll event at any other position came from the user
  let lastTop = 0;
  let pinned = true;
  let current = -1;      // view index of the current search match
  let queued = false;
  let gliding = false;
  let lastGlide = 0;     // timestamp of the previous glide frame (0 = first frame of a glide)

  function makeRow() {
    const row = document.createElement("div");
    row.className = "log-row";
    for (const cls of ["t", "lv", "svc", "msg"]) {
      const cell = document.createElement("span");
      cell.className = cls;
      row.append(cell);
    }
    return row;
  }

  function fill(row, log, index) {
    const [t, lv, svc, msg] = row.children;
    row.dataset.index = index;
    row.dataset.level = log.level;
    t.textContent = clock(log.ts);
    lv.textContent = log.level;
    svc.textContent = log.service;
    paintMatches(msg, log.message, store.matcher);
    const isCurrent = index === current;
    row.classList.toggle("is-current", isCurrent);
    if (isCurrent) row.setAttribute("aria-current", "true"); else row.removeAttribute("aria-current");
  }

  const bottom = () => Math.max(0, spacer.offsetHeight - scroller.clientHeight);
  const setTop = (top) => { scroller.scrollTop = top; expected = scroller.scrollTop; lastTop = expected; };

  function render() {
    queued = false;
    spacer.style.height = `${store.view.length * H}px`;
    const { start, end, offsetY } = getVisibleRange(scroller.scrollTop, scroller.clientHeight, H,
      store.view.length, config.overscan, config.maxRows);
    const count = end - start;
    while (pool.length < count) pool.push(makeRow());
    for (let i = 0; i < pool.length; i++) {
      const row = pool[i];
      if (i < count) {
        fill(row, store.view[start + i], start + i);
        if (row.parentNode !== win) win.append(row);
      } else if (row.parentNode) row.remove();
    }
    win.style.transform = `translateY(${offsetY}px)`;
    onRender(count);
  }

  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(render); } };

  // Glide toward the newest log while pinned; each step is a scrollTop we set, so it never reads as the user.
  function glide(now) {
    gliding = false;
    if (!pinned) { lastGlide = 0; return; }
    spacer.style.height = `${store.view.length * H}px`;
    const gap = bottom() - scroller.scrollTop;
    if (gap <= 0.5) { lastGlide = 0; render(); return; }
    const dt = lastGlide ? now - lastGlide : 16;
    lastGlide = now;
    setTop(scroller.scrollTop + glideStep(gap, dt, scroller.clientHeight, reducedMotion(), config));
    render();
    gliding = true;
    requestAnimationFrame(glide);
  }

  function setPinned(value) {
    if (pinned === value) return;
    pinned = value;
    onPin(pinned);
    if (pinned && !gliding) { gliding = true; requestAnimationFrame(glide); }
  }

  scroller.addEventListener("scroll", () => {
    const top = scroller.scrollTop;
    if (Math.abs(top - expected) > 1) {
      if (top < lastTop - 0.5) setPinned(false);
      else if (top >= bottom() - config.pinSlack) setPinned(true);
    }
    lastTop = top;
    schedule();
  }, { passive: true });
  // Leaving the bottom is decided at the first input, before the browser even scrolls.
  scroller.addEventListener("wheel", (e) => { if (e.deltaY < 0) setPinned(false); }, { passive: true });
  scroller.addEventListener("keydown", (e) => { if (["ArrowUp", "PageUp", "Home"].includes(e.key)) setPinned(false); });

  return {
    get pinned() { return pinned; },
    get rendered() { return win.childElementCount; },
    /** Called after logs arrive or the view changes; `droppedRows` keeps an unpinned reader on the same lines. */
    update(droppedRows = 0) {
      if (droppedRows && !pinned) {
        spacer.style.height = `${store.view.length * H}px`;
        setTop(Math.max(0, scroller.scrollTop - droppedRows * H));
        if (current >= 0) current = Math.max(-1, current - droppedRows);
      }
      if (pinned && !gliding) { gliding = true; requestAnimationFrame(glide); }
      schedule();
    },
    jumpToLatest() { setPinned(true); },
    /** Centres view index `index` in the viewport and marks it as the current match. */
    jumpTo(index) {
      setPinned(false);
      current = index;
      spacer.style.height = `${store.view.length * H}px`;
      const top = index * H - (scroller.clientHeight - H) / 2;
      setTop(Math.min(bottom(), Math.max(0, top)));
      render();
    },
    clearCurrent() { current = -1; schedule(); },
    get current() { return current; },
  };
}
