// Attempt History: the last N unlock attempts, newest first, kept in localStorage.
import { el, store } from "../../shared/dom.js";

export function createHistory(list, empty, clearBtn, { key, size, strings }) {
  let items = store.get(key, []);
  if (!Array.isArray(items)) items = [];

  function render() {
    list.replaceChildren(...items.map((h) => el("li", { class: "attempt", dataset: { result: h.unlocked ? "unlocked" : "denied" } },
      el("span", { class: "a-result" }, h.unlocked ? strings.unlocked : strings.denied),
      el("span", { class: "a-score" }, `${Math.round(h.similarity)}%`),
      el("span", { class: "a-meta" }, strings.historyMeta(h)),
      el("time", { class: "a-time", datetime: new Date(h.at).toISOString() }, new Date(h.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })))));
    empty.hidden = items.length > 0;
    clearBtn.disabled = items.length === 0;
  }

  clearBtn.addEventListener("click", () => { items = []; store.set(key, items); render(); });
  render();
  return {
    add(entry) { items = [entry, ...items].slice(0, size); store.set(key, items); render(); },
    get items() { return items.slice(); },
  };
}
