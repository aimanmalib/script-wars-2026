// Hub page: renders the points board, mission list, build facts and checkpoint table from data files.
import { $, el, reducedMotion } from "../shared/dom.js";

const STRINGS = {
  locked: "Opens at kickoff",
  lockedNote: (when) => `The brief is published at ${when}. Code for this mission is written after that moment.`,
  live: "Live demo",
  code: "Code",
  points: (n) => `${n} pts`,
  stories: ([pass, total]) => `${pass} of ${total} stories pass`,
  board: (earned, total) => `${earned.toLocaleString("en")} of ${total.toLocaleString("en")} points built so far, one cell per point.`,
  boardLabel: (earned, total) => `Points board: ${earned} of ${total} cells lit, one cell per point`,
  emptyCheckpoints: "Checkpoints appear here once the missions open.",
  done: "Done",
  todo: "Not yet",
  facts: [
    "Zero dependencies: every file is plain HTML, CSS or JavaScript, served as written.",
    "Native ES modules served straight from each folder; there is no bundler or build step.",
    "Tested in Chromium at 360, 768 and 1280 px and in WebKit on an iPhone 13 profile.",
  ],
  testsFact: (r) => `${r.passed} automated checks passing across ${r.configs} browser setups, ${r.console_errors} console errors.`,
  testsLink: "Read the test report",
  loadError: "The mission data could not be loaded. Refresh the page to try again.",
  shotAlt: (title) => `Screenshot of ${title}`,
};
const DATA_URL = "assets/missions.json";
const REPORT_URL = "docs/test-report.json";
const REPORT_PAGE = "docs/test-report.md";
const BOARD = { rowsWide: 10, rowsNarrow: 25, narrowBelow: 600, gap: 0.18, bandGap: 0.9, revealMs: 900 };

// A checkpoint may carry its own points (the brief splits some missions unevenly); otherwise the points split evenly.
const earnedOf = (m) => {
  const cps = m.checkpoints || [];
  if (!cps.length) return 0;
  if (cps.every((c) => Number.isFinite(c.points))) return cps.filter((c) => c.done).reduce((s, c) => s + c.points, 0);
  return Math.round((m.points * cps.filter((c) => c.done).length) / cps.length);
};

function drawBoard(canvas, missions, progress) {
  const css = getComputedStyle(document.documentElement);
  const colour = { off: css.getPropertyValue("--line").trim(), on: css.getPropertyValue("--accent").trim() };
  const width = canvas.clientWidth || canvas.width;
  const dpr = window.devicePixelRatio || 1;
  const rows = width < BOARD.narrowBelow ? BOARD.rowsNarrow : BOARD.rowsWide;
  const cols = missions.reduce((s, m) => s + m.points, 0) / rows;
  const cell = width / (cols + (missions.length - 1) * BOARD.bandGap);
  const height = cell * rows;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const size = cell * (1 - BOARD.gap);
  let col = 0;
  missions.forEach((m, i) => {
    const span = m.points / rows;
    const lit = earnedOf(m);
    for (let k = 0; k < m.points; k++) {
      const c = col + Math.floor(k / rows);
      const x = (c + i * BOARD.bandGap) * cell;
      if (x / width > progress) continue;
      ctx.fillStyle = k < lit ? colour.on : colour.off;
      ctx.fillRect(x, (k % rows) * cell, size, size);
    }
    col += span;
  });
}

function renderLegend(figure, missions) {
  const legend = el("ul", { class: "legend" });
  legend.style.gridTemplateColumns = missions.map((m) => `${m.points}fr`).join(" ");
  for (const m of missions) legend.append(el("li", {}, el("span", {}, m.tier), " ", el("span", { class: "num" }, STRINGS.points(m.points))));
  figure.insertBefore(legend, figure.querySelector("figcaption"));
}

function startBoard(missions) {
  const canvas = $("#board");
  const total = missions.reduce((s, m) => s + m.points, 0);
  const earned = missions.reduce((s, m) => s + earnedOf(m), 0);
  $("#board-caption").textContent = STRINGS.board(earned, total);
  canvas.setAttribute("aria-label", STRINGS.boardLabel(earned, total));
  renderLegend(canvas.closest("figure"), missions);
  let done = reducedMotion();
  const draw = (p) => drawBoard(canvas, missions, p);
  if (done) draw(1);
  else {
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / BOARD.revealMs);
      draw(1 - Math.pow(1 - p, 3));
      if (p < 1) requestAnimationFrame(step); else done = true;
    };
    requestAnimationFrame(step);
  }
  new ResizeObserver(() => { if (done) draw(1); }).observe(canvas);
}

function missionRow(m, data) {
  const open = Boolean(m.folder);
  const head = el("div", { class: "m-head" },
    el("span", { class: `tier tier-${m.tier.toLowerCase()}` }, m.tier),
    el("span", { class: "num" }, STRINGS.points(m.points)));
  if (open && m.stories) head.append(el("span", { class: "m-stories" }, STRINGS.stories(m.stories)));
  const body = el("div", { class: "m-body" },
    el("h3", {}, open ? m.title : STRINGS.locked),
    el("p", { class: "m-sum" }, open ? m.summary : STRINGS.lockedNote(data.kickoff_label)));
  const row = el("li", { class: open ? "mission" : "mission is-locked" }, head, body);
  if (open) {
    const [w, h] = m.shot_size || [1280, 800];
    if (m.shot) row.append(el("img", { class: "m-shot", src: m.shot, alt: STRINGS.shotAlt(m.title), width: w, height: h, loading: "lazy" }));
    body.append(el("p", { class: "m-actions" },
      el("a", { class: "btn btn-primary", href: `${m.folder}/` }, STRINGS.live),
      el("a", { class: "btn", href: `${data.repo_url}/tree/main/${m.folder}` }, STRINGS.code)));
  }
  return row;
}

function renderCheckpoints(missions) {
  const body = $("#cp-body");
  const rows = missions.flatMap((m) => (m.checkpoints || []).map((c) => el("tr", {},
    el("td", {}, m.title || m.tier), el("td", {}, c.name),
    el("td", { class: c.done ? "ok" : "todo" }, c.done ? STRINGS.done : STRINGS.todo),
    el("td", {}, el("code", {}, c.test || "")))));
  body.replaceChildren(...(rows.length ? rows : [el("tr", {}, el("td", { colspan: 4, class: "empty" }, STRINGS.emptyCheckpoints))]));
}

async function renderFacts() {
  const list = $("#facts");
  list.replaceChildren(...STRINGS.facts.map((f) => el("li", {}, f)));
  try {
    const res = await fetch(REPORT_URL, { cache: "no-store" });
    if (!res.ok) return;
    const report = await res.json();
    list.append(el("li", {}, STRINGS.testsFact(report), " ", el("a", { href: REPORT_PAGE }, STRINGS.testsLink)));
  } catch { /* report missing: the static facts still stand */ }
}

async function main() {
  renderFacts();
  try {
    const res = await fetch(DATA_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    $("#mission-list").replaceChildren(...data.missions.map((m) => missionRow(m, data)));
    renderCheckpoints(data.missions);
    startBoard(data.missions);
  } catch {
    $("#mission-list").replaceChildren(el("li", { class: "load-error", role: "alert" }, STRINGS.loadError));
  }
}

main();
