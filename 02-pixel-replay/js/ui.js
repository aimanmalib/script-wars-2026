// Small view helpers: arrow-key radiogroups made of buttons, and the time-lapse tape.

/** Arrow keys move between options of a radiogroup made of buttons (tools, palette). */
export function roving(group, pick) {
  group.addEventListener("keydown", (e) => {
    const items = [...group.querySelectorAll("[role=radio]")];
    const k = items.indexOf(e.target);
    if (k < 0) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = items[(k + step + items.length) % items.length];
    pick(next);
    next.focus();
  });
  group.addEventListener("click", (e) => { const b = e.target.closest("[role=radio]"); if (b) pick(b); });
}

/** One block per log entry, coloured by the first colour it paints; merged history redraws the strip. */
export function renderTape(strip, log, merges) {
  if (strip.dataset.merges !== String(merges)) { strip.replaceChildren(); strip.dataset.merges = String(merges); }
  while (strip.children.length > log.length) strip.lastChild.remove();
  for (let n = strip.children.length; n < log.length; n++) {
    const e = log[n];
    const col = e.c.find(([, c]) => c)?.[1] || null;
    const li = document.createElement("li");
    li.dataset.kind = e.k;
    if (col) li.style.setProperty("--tc", col);
    strip.append(li);
  }
}
