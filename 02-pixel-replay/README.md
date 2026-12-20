# PixelReplay

**Live:** https://aimanmalib.github.io/script-wars-2026/02-pixel-replay/ · Brief: [docs/brief/02-pixel-replay.md](../docs/brief/02-pixel-replay.md)

A 16 × 16 pixel art studio built from plain DOM cells. Paint with a click or a drag, pick from a palette or a
custom colour, erase, or flood an area with the Paint Bucket. Undo and Redo work on whole strokes. Replay clears the
grid and redraws everything you did, in order, at 1×, 2× or 4×, with editing locked while it plays. The artwork
and its full history survive a reload, and Export PNG saves the picture as a 512 × 512 image.

![PixelReplay on a 1280 px screen, light theme: a 16 by 16 picture of a sun over the sea, the tool rail on the right and the time-lapse tape under the grid](assets/desktop-light.jpg)

| Replay running at 2× (the bucket fill spreading from the first cell) | iPhone 13 (WebKit), dark theme |
|---|---|
| ![The replay at 2 times speed: the grid is locked, a Replay badge is shown and the bucket fill is spreading outwards](assets/replay-desktop-light.jpg) | ![PixelReplay on an iPhone 13 screen in the dark theme](assets/phone-dark.jpg) |

![The same picture in the dark theme on a 1280 px screen](assets/desktop-dark.jpg)

The screenshots are captured from the real page by [`tools/shots.py`](../tools/shots.py): it picks the colours and
drags the mouse across the cells, so every picture above was painted through the interface.

## User stories → tests

Every row is a test in [tests/test_02_pixel_replay.py](../tests/test_02_pixel_replay.py), run in Chromium at
1280, 768 and 360 px and in WebKit with the iPhone 13 profile. Any console error or warning fails the test. Strokes
are real mouse moves; replay speed is checked from the delays the page hands to `setTimeout`, not from a stopwatch.

| # | User story | Scope | Test | Status |
|---|---|---|---|---|
| 1 | 16 × 16 grid in CSS Grid, listeners on the container only (event delegation) | core | `test_grid_16x16_uses_event_delegation` | ✅ |
| 2 | Click and click-and-drag painting that stops cleanly when released outside the grid | core | `test_click_and_drag_paint_stops_outside_grid` | ✅ |
| 3 | Colour palette, custom `<input type="color">` and an Eraser | core | `test_palette_color_picker_and_eraser` | ✅ |
| 4 | Undo and Redo buttons plus Ctrl+Z / Ctrl+Y (and Ctrl+Shift+Z) | core | `test_undo_redo_buttons_and_shortcuts` | ✅ |
| 5 | A new edit after undoing clears the redo stack | core | `test_new_edit_clears_redo_stack` | ✅ |
| 6 | Every action recorded in order; Replay animates from a blank grid | core | `test_replay_animates_from_blank_grid` | ✅ |
| 7 | 1×, 2× and 4× replay; editing locked while the replay runs | core | `test_replay_speeds_and_edit_lock` | ✅ |
| 8 | Artwork kept in localStorage across reloads; Clear Board button | core | `test_persist_artwork_and_clear_board` | ✅ |
| 9 | Optional: Paint Bucket (flood fill) and Export to PNG (both built) | optional | `test_optional_flood_fill_or_png_export` | ✅ |
| 10 | Zero console errors through the whole flow | core | `test_zero_console_errors_full_flow` | ✅ |
| 11 | README documents the undo/redo and replay data, with screenshots; site deployed | core | `test_readme_documents_history_and_replay` | ✅ |

Question 1 below has its own test in [tests/test_02_pixel_replay_history.py](../tests/test_02_pixel_replay_history.py):
`test_undo_reverts_whole_stroke_and_revisit_keeps_original`.

## Run it locally

From the repository folder run `python3 -m http.server 8000`, then open `http://localhost:8000/02-pixel-replay/`.
ES modules do not load from `file://`; opened from disk the page says so instead of failing silently.

Keyboard: <kbd>B</kbd> brush, <kbd>E</kbd> eraser, <kbd>F</kbd> bucket, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo,
<kbd>Ctrl</kbd>+<kbd>Y</kbd> or <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> redo, <kbd>R</kbd> replay or stop.
On the grid, the arrow keys move between cells and <kbd>Enter</kbd> or <kbd>Space</kbd> uses the current tool.

## How the history and the replay are stored

The code is split into small modules in [`js/`](js/): `config.js` (every number, colour and storage key),
`grid.js` (the DOM grid and its delegated pointer and key listeners), `history.js` (undo, redo and the replay log),
`replay.js` (the timed playback), `fill.js` (flood fill and PNG export) and `ui.js`. [`app.js`](app.js) wires them
together and holds the interface text.

- A **change** is `[index, fromColour, toColour]`; an empty cell is `null`.
- An **action** is one undo step: `{ kind: "paint" | "erase" | "fill" | "clear", color, changes: [change, …] }`.
- `undoStack` and `redoStack` (inside `createHistory()`) hold actions. `record()` pushes onto `undoStack` and sets
  `redoStack = []`, the brief's pattern. `undo()` pops an action, puts back every `fromColour`, and pushes it onto
  `redoStack`; `redo()` does the reverse with `toColour`. Clear Board is an action too, so it can be undone.
- The **log** is separate and append-only: every record, undo and redo adds an entry `{ k: kind, c: [[index,
  colour], …] }` in the order it happened. Replaying the log from a blank grid always ends on the board you see,
  including the strokes you later undid. Past `logLimit` entries (4,000) the two oldest entries are merged into one,
  which paints the same cells, so the end result never changes.
- `localStorage` key `pixelreplay.state.v1` holds `{ v, cells, undo, redo, log, tool, color, speed }`. It is saved
  250 ms after each change and when the page is hidden; `checkSaved()` validates every index and colour before the
  saved state is trusted, so a damaged save starts a blank board instead of an error.

### Question 1: one drag across 5 cells, crossing one cell twice

`grid.js` turns the drag into cell visits: `pointermove` on the grid finds the cell under the pointer with
`elementFromPoint`, and `line()` (Bresenham) fills in any cells a fast flick skipped. Each visit calls
`stroke.touch(i, cells[i], colour)` on the object made by `beginStroke(kind, colour)`. `touch()` keeps a `Map` from
cell index to `[i, from, to]` and returns early when the index is already in the map, so a cell's `from` is the
colour it had **before the stroke started**; crossing it a second time changes nothing. On `pointerup` (anywhere
in the window, also outside the grid) `finish()` drops cells whose colour did not change and returns one action.

So dragging red across five empty cells pushes exactly one entry onto `undoStack`:

```js
{ kind: "paint", color: "#ff2f00",
  changes: [[48, null, "#ff2f00"], [49, null, "#ff2f00"], [50, null, "#ff2f00"], [51, null, "#ff2f00"], [52, null, "#ff2f00"]] }
```

If cell 48 was blue before and the drag goes over it, away and back again, its change is still
`[48, "#1f5eff", "#ff2f00"]`, and Ctrl+Z turns it blue again, not empty.

### Question 2: undoStack or a separate log? Changing speed or clearing during a replay

A separate log. `createReplay()` in `replay.js` is started with `history.log`, flattens it into one frame per cell,
and paints one frame per `setTimeout` tick on a blank grid. Your real board (`cells` in `app.js`) is never touched
by the replay; when it ends or is stopped, `onEnd()` paints `cells` back.

- **Changing the speed** while it runs: `tick()` computes the next delay as `cellMs / hooks.speed()` (or
  `strokeGapMs / speed()` between two actions) every time it schedules itself, and `speed()` reads the current
  setting. Switching 1× to 4× halfway therefore takes effect from the next cell; nothing restarts.
- **Clear Board** while it runs: `clearBoard()` first calls `replay.stop()`, which clears the timer and runs
  `onEnd(false)` so the real artwork is back on screen, and only then clears it as one undoable action (the button
  asks for a second press within 4 seconds).
- **Editing** while it runs is refused at every entry point: the grid's `onStart` and `onKeyPaint` check
  `replay.running` (a pointerdown returns `false`, so no stroke opens) and `step()` refuses undo and redo. Clicks,
  drags, Enter / Space and Ctrl+Z / Ctrl+Y do nothing; the tool and colour buttons are disabled and the grid has
  `aria-disabled="true"`.

### Paint Bucket and Export to PNG

`floodFill(cells, size, start, colour)` is a breadth-first fill with an explicit queue (no recursion, so no call-stack
limit) over the four neighbours; the whole fill is one undo step, and in the replay it spreads outwards from the
cell you clicked. `toPng()` draws each painted cell as a 32 × 32 square on an off-screen `<canvas>` (empty cells
stay transparent), and `download()` saves the `toBlob()` result as `pixelreplay.png`.

## Design decisions

- The grid sits on a mat with a faint checkerboard, so an empty cell reads as empty in both themes and painted
  colours are never tinted. The time-lapse tape under the grid shows one block per recorded action in its colour;
  during a replay the current block is outlined and the earlier ones fade.
- During a replay the grid gets an outline and a "Replay" badge, the Replay button becomes Stop, and the status
  line says editing is locked, so the lock is never silent.
- Grid cells are a roving-focus ARIA grid: one Tab stop, arrow keys inside, each cell labelled with its row, column
  and colour.

## Assumptions

- "Group a continuous drag stroke or individual cell edits": a drag is one undo step, a single click is one step,
  and a bucket fill is one step.
- "Replay every recorded paint action": undo and redo are part of the history, so the replay shows them too and
  always ends on the current picture.
- Choosing a colour while the Eraser is active switches back to the Brush.

## Known limits

- Cells on a 360 px phone are about 20 px wide; they are the drawing surface (WCAG 2.5.8 essential exception),
  and every control around them is at least 44 px.
- The history lives in this browser's `localStorage`; very long sessions merge the oldest replay entries.
