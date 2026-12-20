// Undo / redo stacks and the replay log. A change is [index, fromColour, toColour]; colour null = empty cell.
// An action is one undo step: { kind: "paint" | "erase" | "fill" | "clear", color, changes: [[i, from, to], …] }.

/** Collects one pointerdown → pointerup stroke. The first visit to a cell keeps its original colour (Question 1). */
export function beginStroke(kind, color) {
  const touched = new Map();
  return {
    kind, color,
    touch(i, from, to) {
      if (touched.has(i)) return false;     // second pass over the same cell: nothing new to remember
      touched.set(i, [i, from, to]);
      return true;
    },
    finish() {
      const changes = [...touched.values()].filter(([, from, to]) => from !== to);
      return changes.length ? { kind, color, changes } : null;
    },
  };
}

/**
 * undoStack and redoStack hold actions. log is the separate, append-only time-lapse: every do, undo and redo
 * becomes an entry { k: kind, c: [[i, colour], …] } in the order it happened, so replaying it from a blank grid
 * always ends on the board you see.
 */
export function createHistory({ undoLimit, logLimit }, saved = {}) {
  let undoStack = saved.undo || [];
  let redoStack = saved.redo || [];
  const log = saved.log || [];
  let merges = 0;

  const toLog = (k, pairs) => { log.push({ k, c: pairs }); compact(); };

  /** Over the limit, the two oldest entries merge into one; applying the merged entry gives the same grid. */
  function compact() {
    while (log.length > logLimit) {
      const [a, b] = log.splice(0, 2);
      const merged = new Map(a.c);
      for (const [i, col] of b.c) merged.set(i, col);
      log.unshift({ k: "merged", c: [...merged] });
      merges++;
    }
  }

  return {
    record(action) {
      undoStack.push(action);
      if (undoStack.length > undoLimit) undoStack.shift();
      redoStack = [];                         // a new edit after undo clears the redo branch
      toLog(action.kind, action.changes.map(([i, , to]) => [i, to]));
    },
    undo() {
      if (!undoStack.length) return null;
      const action = undoStack.pop();
      redoStack.push(action);
      toLog("undo", action.changes.map(([i, from]) => [i, from]).reverse());
      return action;
    },
    redo() {
      if (!redoStack.length) return null;
      const action = redoStack.pop();
      undoStack.push(action);
      toLog("redo", action.changes.map(([i, , to]) => [i, to]));
      return action;
    },
    get undoSize() { return undoStack.length; },
    get redoSize() { return redoStack.length; },
    get log() { return log; },
    get merges() { return merges; },
    snapshot: () => ({ undo: undoStack, redo: redoStack, log }),
  };
}

const HEX = /^#[0-9a-f]{6}$/;
const colourOk = (c) => c === null || (typeof c === "string" && HEX.test(c));

/** Validates a saved state before it is trusted; anything malformed returns null and the page starts blank. */
export function checkSaved(s, cellCount) {
  const idx = (i) => Number.isInteger(i) && i >= 0 && i < cellCount;
  const actionOk = (a) => a && typeof a.kind === "string" && Array.isArray(a.changes)
    && a.changes.every((c) => Array.isArray(c) && idx(c[0]) && colourOk(c[1]) && colourOk(c[2]));
  const entryOk = (e) => e && typeof e.k === "string" && Array.isArray(e.c)
    && e.c.every((p) => Array.isArray(p) && idx(p[0]) && colourOk(p[1]));
  if (!s || s.v !== 1 || !Array.isArray(s.cells) || s.cells.length !== cellCount || !s.cells.every(colourOk)) return null;
  if (![s.undo, s.redo, s.log].every(Array.isArray)) return null;
  if (!s.undo.every(actionOk) || !s.redo.every(actionOk) || !s.log.every(entryOk)) return null;
  return s;
}
