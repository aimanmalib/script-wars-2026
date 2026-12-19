# GateCraft (Lite)

**Live:** https://aimanmalib.github.io/script-wars-2026/05-gatecraft/ · Brief: [docs/brief/05-gatecraft.md](../docs/brief/05-gatecraft.md)

A logic bench on a fixed 48 × 30 grid, drawn in SVG. Place AND, OR, XOR and NOT gates, toggle inputs and LEDs, drag
them around, wire an output pin to an input pin, and watch HIGH and LOW move through the circuit tick by tick.

Status: Checkpoint 1 (workspace and wiring) is built. Checkpoints 2 and 3 are in progress; their tests are marked
pending until they pass.

## User stories → tests

Every row is a test in [tests/test_05_gatecraft.py](../tests/test_05_gatecraft.py), run in Chromium at 1280, 768 and
360 px and in WebKit with the iPhone 13 profile. Any console error or warning fails the test.

| # | User story | Scope | Test | Status |
|---|---|---|---|---|
| 1 | Fixed-grid circuit workspace in pure SVG, no libraries | CP1 | `test_fixed_grid_workspace_renders` | ✅ |
| 2 | Place, drag and delete AND, OR, NOT, XOR, Toggle Input and LED Output | CP1 | `test_place_drag_delete_components` | ✅ |
| 3 | Wire an output pin to an input pin; delete a single wire on click | CP1 | `test_wire_output_to_input_and_delete_wire` | ✅ |
| 4 | HIGH and LOW visible on wires, pins and LEDs in real time | CP1 | `test_high_low_states_visible` | ✅ |
| 5 | Double-buffered tick loop with Play, Pause, Single-Step and tick speed | CP2 | `test_tick_loop_play_pause_step_speed` | pending |
| 6 | SR-Latch feedback without stack overflow or freezing | CP2 | `test_sr_latch_feedback_without_overflow` | pending |
| 7 | Deleting a gate removes every attached wire | CP1 | `test_deleting_gate_removes_its_wires` | ✅ |
| 8 | One-click demo preset | CP3 | `test_one_click_preset` | pending |
| 9 | JSON export and import, auto-save to localStorage | CP3 | `test_json_export_import_and_autosave` | pending |
| 10 | Optional: clock pulse, undo/redo or timing diagram | optional | `test_optional_clock_undo_or_timing_diagram` | pending |
| 11 | Zero console errors across wiring, deletion and JSON import/export | core | `test_zero_console_errors_wiring_and_io` | pending |
| 12 | README documents the tick loop and JSON schema, with screenshots | core | `test_readme_documents_tick_loop_and_schema` | pending |

## Run it locally

From the repository folder run `python3 -m http.server 8000`, then open `http://localhost:8000/05-gatecraft/`.
ES modules do not load from `file://`; opened from disk the page says so instead of failing silently.

## How it is built

| File | Job |
|---|---|
| `js/config.js` | Every number and list: grid size, part footprint, tick length, drag threshold, the part types |
| `js/circuit.js` | Graph state: `parts` and `wires` maps, `add`, `move`, `remove`, `connect`, `disconnect`, change events |
| `js/sim.js` | `stepSimulation(circuit)`: every part reads the previous tick's wire values into `nextStates`, then all outputs and wires are written at once |
| `js/shapes.js` | Gate symbols as SVG paths and the pin positions the wires meet |
| `js/board.js` | Renders the grid, parts and wires, and paints HIGH / LOW after each tick |
| `js/interact.js` | Pointer dragging with grid snapping, pin-to-pin wiring, wire deletion, keyboard equivalents |
| `app.js` | Wires the modules together, holds every UI string in `STRINGS`, runs the tick loop |

HIGH is never shown by colour alone: a HIGH wire is solid and thicker, a LOW wire is dashed; a HIGH pin is filled, a
LOW pin is hollow; toggles and LEDs print `1` or `0`.

Keyboard: <kbd>Tab</kbd> to a part, arrow keys move it one cell, <kbd>W</kbd> starts a wire from its output, then on
the target part <kbd>Enter</kbd> (first free input), <kbd>1</kbd> or <kbd>2</kbd> picks the input. <kbd>Space</kbd>
flips a toggle, <kbd>U</kbd> removes the wires into a part, <kbd>Delete</kbd> deletes it, <kbd>Esc</kbd> cancels.

## Assumptions

- An input pin takes one driver. Wiring a second output into the same input replaces the old wire; an output can fan
  out to any number of inputs.
- "Delete individual wires on click": a click (or a tap that does not turn into a scroll) on a wire deletes it.
  Hovering a wire highlights it first.
- Until Checkpoint 2 adds the controls, the tick loop runs on its own at a fixed 100 ms per tick.
