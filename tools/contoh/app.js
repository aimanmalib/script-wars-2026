// Toolkit sample: proves shared helpers + the test harness. Not mission code.
import { $, el, store, announce } from "../../shared/dom.js";

const STRINGS = {
  required: "Type an item name before adding it.",
  duplicate: "That item is already on the list.",
  added: (name) => `Added ${name}.`,
};
const KEY = "toolkit-sample-items";
let items = store.get(KEY, []);

function render() {
  $("#list").replaceChildren(...items.map((it, i) => el("li", {},
    el("label", {}, el("input", { type: "checkbox", checked: it.done, onchange: (e) => toggle(i, e.target.checked) }), it.name))));
  $("#empty").hidden = items.length > 0;
}

function toggle(i, done) { items[i].done = done; store.set(KEY, items); }

function showError(msg) {
  const err = $("#item-error");
  err.textContent = msg;
  err.hidden = !msg;
  $("#item").setAttribute("aria-invalid", msg ? "true" : "false");
}

$("#add-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("#item").value.trim();
  if (!name) return showError(STRINGS.required);
  if (items.some((it) => it.name.toLowerCase() === name.toLowerCase())) return showError(STRINGS.duplicate);
  showError("");
  items = [...items, { name, done: false }];
  store.set(KEY, items);
  $("#item").value = "";
  render();
  announce(STRINGS.added(name));
});

render();
