// Keystroke capture for one input. Keeps exactly one performance.now() timestamp per character in the field.

const PASTE = /^insertFrom(Paste|Drop|Yank)|^insertReplacementText/;

/**
 * trackInput(input, { onChange(stamps, value), onBlocked(reason) })
 * - keydown stamps a printable key with performance.now(); modifiers (Shift, CapsLock, Alt…) are never stamped.
 * - event.repeat (a held key) is cancelled, so no character and no timestamp are added.
 * - the input event reconciles the stamps with the text: one character added at the end = push the stamp,
 *   characters removed from the end (Backspace, clearing) = truncate, any other edit = reset the attempt.
 * - paste, drop, copy and cut are blocked.
 */
export function trackInput(input, { onChange = () => {}, onBlocked = () => {} } = {}) {
  let stamps = [];
  let last = "";
  let keyTime = null;
  const block = (e, reason) => { e.preventDefault(); onBlocked(reason); };

  input.addEventListener("keydown", (e) => {
    if (e.isComposing || e.key === "Tab") return;
    if (e.repeat) {
      if (e.key !== "Enter") block(e, "repeat");
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) keyTime = performance.now();
  });
  for (const type of ["paste", "drop"]) input.addEventListener(type, (e) => block(e, "paste"));
  for (const type of ["copy", "cut"]) input.addEventListener(type, (e) => block(e, "copy"));
  input.addEventListener("beforeinput", (e) => { if (PASTE.test(e.inputType || "")) block(e, "paste"); });

  input.addEventListener("input", () => {
    const value = input.value;
    if (value === "") stamps = [];
    else if (value.length === last.length + 1 && value.startsWith(last)) stamps.push(keyTime ?? performance.now());
    else if (value.length < last.length && last.startsWith(value)) stamps.length = value.length;
    else {
      stamps = [];
      input.value = "";
      onBlocked("edit");
    }
    keyTime = null;
    last = input.value;
    onChange(stamps.slice(), last);
  });

  return {
    get stamps() { return stamps.slice(); },
    get value() { return last; },
    reset() { stamps = []; last = ""; keyTime = null; input.value = ""; onChange([], ""); },
  };
}
