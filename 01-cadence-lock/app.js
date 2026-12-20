// CadenceLock: wires the keystroke trackers, the scoring, the cadence strip and the history together.
import { $, store } from "../shared/dom.js";
import { CONFIG } from "./js/config.js";
import { getIntervals, averageProfile, scoreAttempt, hashPhrase } from "./js/rhythm.js";
import { trackInput } from "./js/keys.js";
import { createChart } from "./js/chart.js";
import { createHistory } from "./js/history.js";

const STRINGS = {
  scale: (ms) => `${ms} ms`,
  gapText: (n, from, to, exp, gap) => [`Gap ${n}${from && to ? `, ${from} to ${to}` : ""}:`,
    exp == null ? "" : `enrolled ${Math.round(exp)} ms,`,
    gap ? `typed ${Math.round(gap.compared)} ms${gap.within == null ? "" : gap.within ? ", within tolerance" : ", outside tolerance"}` : "not typed yet"].join(" "),
  pip: (i, done) => `Sample ${i}${done ? " recorded" : " to do"}`,
  tol: (t) => `${t}% · pass mark ${100 - t}%`,
  unlocked: "Unlocked",
  denied: "Access denied",
  locked: "Locked",
  historyMeta: (h) => `${h.mode === "normalized" ? "Normalized" : "Strict"} · tolerance ${h.tolerance}%${h.reason === "phrase" ? " · wrong passphrase" : ""}`,
  detailMatch: (r) => `${r.similarity}% rhythm match, pass mark ${r.passMark}%.`,
  rescored: (t) => ` Re-scored at ${t}% tolerance.`,
  wrongPhrase: "The passphrase is not the enrolled one, so the rhythm was not compared.",
  idleNoProfile: "Enroll a passphrase to start.",
  idleReady: "Type the passphrase below in your rhythm.",
  tooShort: (n) => `Use at least ${n} characters so there is a rhythm to measure.`,
  tooLong: (n) => `Keep it to ${n} characters or fewer.`,
  notSame: "That was not the same passphrase as sample 1, so it was not counted. Type it exactly as before.",
  sampleDone: (n, of) => `Sample ${n} of ${of} recorded. Type it again in the same rhythm.`,
  saved: (gaps) => `Profile saved on this device: ${gaps} gaps averaged over ${CONFIG.enrollSamples} samples. Now unlock it.`,
  enrolledNote: "A profile is enrolled. Re-enroll to replace it.",
  firstSample: `Type a passphrase, then press Enter. You will type it ${CONFIG.enrollSamples} times.`,
  needProfile: "Enroll a passphrase first.",
  empty: "Type the passphrase first.",
  forgetArm: "Press again to delete",
  forget: "Re-enroll",
  forgotten: "Profile deleted. Enroll a new passphrase.",
  noCrypto: "This browser cannot hash the passphrase here. Open the page over https or localhost.",
  blocked: {
    paste: "Pasting is blocked. Type the passphrase so its rhythm can be measured.",
    copy: "Copying is blocked in this field.",
    repeat: "Held keys are ignored. Press each key once.",
    edit: "Editing inside the text breaks the timing, so the field was cleared. Type it again from the start.",
  },
};

const saved = store.get(CONFIG.keys.settings, {}) || {};
const settings = {
  tolerance: Math.min(CONFIG.tolerance.max, Math.max(CONFIG.tolerance.min, Number(saved.tolerance) || CONFIG.tolerance.initial)),
  mode: saved.mode === "normalized" || saved.mode === "strict" ? saved.mode : CONFIG.defaultMode,
};
let profile = validProfile(store.get(CONFIG.keys.profile, null));
let samples = [];
let firstPhrase = null;
let lastAttempt = null;
let attempts = 0;

function validProfile(p) {
  return p && typeof p.hash === "string" && Array.isArray(p.intervals) && p.intervals.length >= CONFIG.minLength - 1
    && p.intervals.every((n) => Number.isFinite(n) && n >= 0) ? p : null;
}

const chart = createChart($("#strip"), $("#scale"), STRINGS, CONFIG.chartFloorMs);
const history = createHistory($("#history"), $("#history-empty"), $("#clear-history"),
  { key: CONFIG.keys.history, size: CONFIG.historySize, strings: STRINGS });
const opts = () => ({ mode: settings.mode, tolerance: settings.tolerance, minGapMs: CONFIG.minGapMs });

/** Typed gaps with no profile to compare against are shown as plain bars. */
function liveResult(expected, intervals) {
  if (expected.length) return scoreAttempt(expected, intervals, opts());
  return { gaps: intervals.map((a) => ({ expected: null, actual: a, compared: a, within: null })) };
}

function draw(expected, intervals, chars, title) {
  $("#strip-title").textContent = title;
  chart.render({ expected, result: liveResult(expected, intervals), chars });
  $("#strip-empty").hidden = expected.length > 0 || intervals.length > 0;
}

function verdict(state, title, detail, score = "") {
  const v = $("#verdict");
  v.dataset.state = state;
  $("#v-title").textContent = title;
  $("#v-detail").textContent = detail;
  $("#v-score").textContent = score;
}

function showResult(result, rescored) {
  verdict(result.unlocked ? "unlocked" : "denied", result.unlocked ? STRINGS.unlocked : STRINGS.denied,
    STRINGS.detailMatch(result) + (rescored ? STRINGS.rescored(settings.tolerance) : ""), `${Math.round(result.similarity)}%`);
}

function renderEnroll(message) {
  const done = Boolean(profile);
  $("#pips").replaceChildren(...Array.from({ length: CONFIG.enrollSamples }, (_, i) => {
    const li = document.createElement("li");
    const filled = done || i < samples.length;
    li.dataset.done = String(filled);
    li.textContent = STRINGS.pip(i + 1, filled);
    return li;
  }));
  $("#enroll-input").disabled = done;
  $("#enroll-btn").disabled = done;
  $("#enrolled").hidden = !done;
  $("#unlock-input").disabled = !done;
  $("#unlock-btn").disabled = !done;
  $("#enroll-msg").textContent = message ?? (done ? STRINGS.enrolledNote : STRINGS.firstSample);
  if (!lastAttempt) verdict("idle", STRINGS.locked, done ? STRINGS.idleReady : STRINGS.idleNoProfile);
}

const enrollTrack = trackInput($("#enroll-input"), {
  onChange: (stamps, value) => draw(samples.length ? averageProfile(samples) : [], getIntervals(stamps), value,
    `Enrollment sample ${samples.length + 1}`),
  onBlocked: (reason) => { $("#enroll-msg").textContent = STRINGS.blocked[reason]; },
});
const unlockTrack = trackInput($("#unlock-input"), {
  onChange: (stamps, value) => profile && draw(profile.intervals, getIntervals(stamps), value, "Unlock attempt"),
  onBlocked: (reason) => { $("#unlock-msg").textContent = STRINGS.blocked[reason]; },
});

$("#enroll-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (profile) return;
  const value = enrollTrack.value;
  const msg = $("#enroll-msg");
  if (value.length < CONFIG.minLength) { msg.textContent = STRINGS.tooShort(CONFIG.minLength); return; }
  if (value.length > CONFIG.maxLength) { msg.textContent = STRINGS.tooLong(CONFIG.maxLength); return; }
  if (firstPhrase !== null && value !== firstPhrase) { enrollTrack.reset(); msg.textContent = STRINGS.notSame; return; }
  samples.push(getIntervals(enrollTrack.stamps));
  firstPhrase = value;
  enrollTrack.reset();
  if (samples.length < CONFIG.enrollSamples) { renderEnroll(STRINGS.sampleDone(samples.length, CONFIG.enrollSamples)); return; }
  let hash;
  try { hash = await hashPhrase(firstPhrase); } catch { msg.textContent = STRINGS.noCrypto; return; }
  profile = { v: 1, hash, length: firstPhrase.length, intervals: averageProfile(samples), samples: samples.length, createdAt: Date.now() };
  store.set(CONFIG.keys.profile, profile);
  samples = [];
  firstPhrase = null;
  renderEnroll(STRINGS.saved(profile.intervals.length));
  draw(profile.intervals, [], "", "Enrolled rhythm");
  $("#unlock-input").focus();
});

$("#unlock-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("#unlock-msg");
  if (!profile) { msg.textContent = STRINGS.needProfile; return; }
  const value = unlockTrack.value;
  if (!value) { msg.textContent = STRINGS.empty; return; }
  const intervals = getIntervals(unlockTrack.stamps);
  let same = false;
  try { same = value.length === profile.length && (await hashPhrase(value)) === profile.hash; } catch { msg.textContent = STRINGS.noCrypto; return; }
  unlockTrack.reset();
  msg.textContent = "";
  $("#verdict").dataset.attempts = String(++attempts);
  const entry = { at: Date.now(), mode: settings.mode, tolerance: settings.tolerance };
  if (!same) {
    lastAttempt = null;
    verdict("denied", STRINGS.denied, STRINGS.wrongPhrase, "0%");
    history.add({ ...entry, similarity: 0, unlocked: false, reason: "phrase" });
    return;
  }
  const result = scoreAttempt(profile.intervals, intervals, opts());
  lastAttempt = { intervals, chars: value };
  draw(profile.intervals, intervals, value, "Last attempt");
  showResult(result, false);
  history.add({ ...entry, similarity: result.similarity, unlocked: result.unlocked });
});

for (const input of [$("#enroll-input"), $("#unlock-input")]) {
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") (input.id === "enroll-input" ? enrollTrack : unlockTrack).reset();
  });
}

let armed = 0;
$("#forget").addEventListener("click", () => {
  const btn = $("#forget");
  if (!armed) {
    btn.textContent = STRINGS.forgetArm;
    btn.dataset.armed = "";
    armed = setTimeout(() => { armed = 0; btn.textContent = STRINGS.forget; delete btn.dataset.armed; }, CONFIG.forgetConfirmMs);
    return;
  }
  clearTimeout(armed);
  armed = 0;
  btn.textContent = STRINGS.forget;
  delete btn.dataset.armed;
  try { localStorage.removeItem(CONFIG.keys.profile); } catch { /* storage unavailable: the profile only lived in memory */ }
  profile = null;
  lastAttempt = null;
  renderEnroll(STRINGS.forgotten);
  draw([], [], "", "Cadence");
  $("#enroll-input").focus();
});

function applySettings() {
  store.set(CONFIG.keys.settings, settings);
  $("#tol-out").textContent = STRINGS.tol(settings.tolerance);
  if (profile && lastAttempt) {
    draw(profile.intervals, lastAttempt.intervals, lastAttempt.chars, "Last attempt");
    showResult(scoreAttempt(profile.intervals, lastAttempt.intervals, opts()), true);
  } else if (profile && unlockTrack.value) {
    draw(profile.intervals, getIntervals(unlockTrack.stamps), unlockTrack.value, "Unlock attempt");
  }
}

const tol = $("#tolerance");
Object.assign(tol, { min: CONFIG.tolerance.min, max: CONFIG.tolerance.max, step: CONFIG.tolerance.step, value: settings.tolerance });
tol.addEventListener("input", () => { settings.tolerance = Number(tol.value); applySettings(); });
for (const radio of document.querySelectorAll('input[name="mode"]')) {
  radio.checked = radio.value === settings.mode;
  radio.addEventListener("change", () => { settings.mode = radio.value; applySettings(); });
}

renderEnroll();
draw(profile ? profile.intervals : [], [], "", profile ? "Enrolled rhythm" : "Cadence");
$("#tol-out").textContent = STRINGS.tol(settings.tolerance);
document.documentElement.dataset.ready = "";
