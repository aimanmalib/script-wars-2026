// LogStream: wires the log source, the store, the virtual viewport, search and the stats together.
import { $, announce, reducedMotion } from "../shared/dom.js";
import { CONFIG } from "./js/config.js";
import { createSource } from "./js/generator.js";
import { createStore } from "./js/store.js";
import { createViewport } from "./js/viewport.js";
import { buildMatcher } from "./js/search.js";
import { createSparkline } from "./js/sparkline.js";

const STRINGS = {
  loading: (n, total) => `Loading logs: ${fmt(n)} of ${fmt(total)}`,
  pause: "Pause stream",
  resume: "Resume stream",
  paused: "Stream paused. New logs wait until you resume.",
  resumed: "Stream resumed.",
  noQuery: "Type to search",
  noMatches: "No matches",
  matches: (n) => `${fmt(n)} ${n === 1 ? "match" : "matches"}`,
  position: (i, n) => `Match ${fmt(i)} of ${fmt(n)}`,
  badRegex: (msg) => `That pattern is not a valid regular expression: ${msg}. Fix it or turn Regex off.`,
  emptyLevels: "Every level is hidden. Turn on INFO, WARN, ERROR or DEBUG to see logs.",
  latest: "Back at the latest log.",
};
const fmt = (n) => n.toLocaleString("en");

document.documentElement.style.setProperty("--row", `${CONFIG.rowHeight}px`);

const source = createSource();
const store = createStore();
const spark = createSparkline($("#spark"));
const latestBtn = $("#latest");
const stat = { total: $("#stat-total"), filtered: $("#stat-filtered"), dom: $("#stat-dom"), errors: $("#stat-errors") };
const view = createViewport({
  scroller: $("#log-pane"), spacer: $("#spacer"), win: $("#window"), store, reducedMotion,
  onPin: (pinned) => { latestBtn.hidden = pinned; },
  onRender: () => { stat.dom.textContent = fmt(document.querySelectorAll(".log-row").length); },
});

let ready = false;
let matchPos = -1; // index into store.matches of the current match

// --- stats --------------------------------------------------------------------------------------------------------
let statsQueued = false;
function stats() {
  if (statsQueued) return;
  statsQueued = true;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    statsQueued = false;
    stat.total.textContent = fmt(store.received);
    stat.filtered.textContent = fmt(store.view.length);
  }));
}
setInterval(() => { spark.tick(); stat.errors.textContent = fmt(spark.lastSecond); }, 1000);

function emptyState() {
  const msg = store.levels.size === 0 ? STRINGS.emptyLevels : "";
  $("#empty").textContent = msg;
  $("#empty").hidden = !msg || !ready;
}

// --- stream ---------------------------------------------------------------------------------------------------------
function onLogs(logs) {
  spark.add(logs);
  const before = store.matches.length;
  view.update(store.add(logs));
  if (store.matcher && store.matches.length !== before) countMatches();
  stats();
}

function setPaused(paused) {
  if (paused) source.stop(); else source.start(onLogs);
  const btn = $("#pause");
  btn.setAttribute("aria-pressed", String(paused));
  btn.classList.toggle("is-paused", paused);
  $("#pause-label").textContent = paused ? STRINGS.resume : STRINGS.pause;
  announce(paused ? STRINGS.paused : STRINGS.resumed);
}
$("#pause").addEventListener("click", () => setPaused(source.running));

// --- levels (one delegated listener for the group) -----------------------------------------------------------------
$("#levels").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-level]");
  if (!btn) return;
  const on = btn.getAttribute("aria-pressed") !== "true";
  btn.setAttribute("aria-pressed", String(on));
  store.setLevel(btn.dataset.level, on);
  afterViewChange();
});

function afterViewChange() {
  matchPos = -1;
  view.clearCurrent();
  countMatches();
  emptyState();
  view.update();
  stats();
}

// --- search ---------------------------------------------------------------------------------------------------------
const q = $("#q"), regex = $("#regex"), qError = $("#q-error"), count = $("#match-count");
let searchTimer = 0;
function runSearch() {
  const { matcher, error } = buildMatcher(q.value, regex.checked);
  qError.hidden = !error;
  qError.textContent = error ? STRINGS.badRegex(error) : "";
  q.setAttribute("aria-invalid", error ? "true" : "false");
  if (error) return;
  store.setMatcher(matcher);
  afterViewChange();
}
q.addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, CONFIG.searchDelayMs); });
regex.addEventListener("change", runSearch);

function countMatches() {
  const n = store.matches.length;
  $("#prev").disabled = $("#next").disabled = n === 0;
  if (!store.matcher) count.textContent = STRINGS.noQuery;
  else if (!n) count.textContent = STRINGS.noMatches;
  else count.textContent = matchPos >= 0 ? STRINGS.position(matchPos + 1, n) : STRINGS.matches(n);
}

function step(dir) {
  const n = store.matches.length;
  if (!n) return;
  if (matchPos < 0 || store.matches[matchPos] !== view.current) {
    // Start from the top row on screen, so the first jump lands on the next match below what the reader sees.
    const topRow = Math.floor($("#log-pane").scrollTop / CONFIG.rowHeight);
    matchPos = store.matchFrom(topRow);
    if (dir < 0) matchPos = (matchPos - 1 + n) % n;
  } else {
    matchPos = (matchPos + dir + n) % n;
  }
  view.jumpTo(store.matches[matchPos]);
  countMatches();
  stats();
}
$("#next").addEventListener("click", () => step(1));
$("#prev").addEventListener("click", () => step(-1));
$("#search-form").addEventListener("submit", (e) => { e.preventDefault(); clearTimeout(searchTimer); runSearch(); step(1); });
q.addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  clearTimeout(searchTimer);
  if (q.value && !store.matcher) runSearch();
  step(e.shiftKey ? -1 : 1);
});

latestBtn.addEventListener("click", () => { view.jumpToLatest(); announce(STRINGS.latest); });

// --- keyboard shortcuts (ignored while typing) ---------------------------------------------------------------------
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input, textarea, select")) return;
  if (e.key === "/") { e.preventDefault(); q.focus(); q.select(); }
  else if (e.key === "p" || e.key === "P") { if (ready) setPaused(source.running); }
  else if (e.key === "End" && e.target.id !== "log-pane") { e.preventDefault(); view.jumpToLatest(); }
});
$("#log-pane").addEventListener("keydown", (e) => { if (e.key === "End") view.jumpToLatest(); });

// --- load -----------------------------------------------------------------------------------------------------------
$("#loading").textContent = STRINGS.loading(0, CONFIG.initialLogs);
source.loadInitial((logs, done) => {
  store.add(logs);
  $("#loading").textContent = STRINGS.loading(done, CONFIG.initialLogs);
  view.update();
  stats();
}).then(() => {
  ready = true;
  $("#loading").hidden = true;
  source.start(onLogs);
  document.documentElement.dataset.ready = "";
});
