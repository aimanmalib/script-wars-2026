// The cadence strip: one column per key gap, the enrolled gap as a hollow bar and the typed gap as a solid one.
import { el } from "../../shared/dom.js";

const keyLabel = (ch) => (ch === " " ? "space" : ch);
const keyCap = (ch) => (ch === " " ? "\u2423" : ch); // open box: the printed symbol for the space key

/**
 * createChart(list, scaleLabel, strings, floorMs) → render({ expected, result, chars })
 * expected: enrolled gaps (ms). result: scoreAttempt() output or null. chars: the characters typed so far.
 */
export function createChart(list, scaleLabel, strings, floorMs) {
  function render({ expected = [], result = null, chars = "" }) {
    const gaps = result ? result.gaps : [];
    const scale = Math.max(floorMs, ...expected, ...gaps.map((g) => g.compared));
    scaleLabel.textContent = strings.scale(Math.round(scale));
    const count = Math.max(expected.length, gaps.length);
    const items = [];
    for (let i = 0; i < count; i++) {
      const gap = gaps[i];
      const exp = expected[i];
      const state = !gap ? "untyped" : gap.within == null ? "raw" : gap.within ? "match" : "miss";
      const from = chars[i] == null ? "" : keyLabel(chars[i]);
      const to = chars[i + 1] == null ? "" : keyLabel(chars[i + 1]);
      const expBar = el("span", { class: "bar exp", "aria-hidden": "true" });
      const actBar = el("span", { class: "bar act", "aria-hidden": "true" });
      expBar.style.setProperty("--h", exp == null ? "0" : String(Math.min(1, exp / scale)));
      actBar.style.setProperty("--h", gap ? String(Math.min(1, gap.compared / scale)) : "0");
      items.push(el("li", { class: "gap", dataset: { state } },
        el("span", { class: "bars" }, expBar, actBar),
        el("span", { class: "pair", "aria-hidden": "true" }, chars[i + 1] == null ? String(i + 1)
          : [el("span", { class: "from" }, keyCap(chars[i])), el("span", { class: "to" }, keyCap(chars[i + 1]))]),
        el("span", { class: "visually-hidden" }, strings.gapText(i + 1, from, to, exp, gap))));
    }
    list.replaceChildren(...items);
    list.dataset.count = String(count);
  }
  return { render };
}
