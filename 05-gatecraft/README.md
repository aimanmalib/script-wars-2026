# GateCraft (Lite)

**Live:** https://aimanmalib.github.io/script-wars-2026/05-gatecraft/ · Brief: [docs/brief/05-gatecraft.md](../docs/brief/05-gatecraft.md)

A logic bench on a fixed 48 × 30 grid, drawn in SVG. Place AND, OR, XOR, NOT, NAND and NOR gates, toggle inputs, a clock pulse and LEDs, drag
them around, wire an output pin to an input pin, and watch HIGH and LOW move through the circuit tick by tick. Play, Pause, Step and a tick-speed slider drive the
simulation, so feedback circuits such as a two-NOR SR latch run without recursion.

A first visit opens on the SR latch demo, ready to run; **Clear board** starts from scratch. One click on **Load SR
latch**, **Load half adder**, **Load full adder** or **Load clock blinker** puts a working demo on the board. **Undo**
and **Redo** (or <kbd>Ctrl</kbd>+<kbd>Z</kbd> and <kbd>Ctrl</kbd>+<kbd>Y</kbd>) step through every edit, demo load and import. **Export JSON** downloads the
board as a file, **Import JSON** loads one back after checking it, and every edit is auto-saved to `localStorage`, so a
reload brings the board back.

![GateCraft on a 1280 px screen, light theme: the SR latch demo with S held HIGH, Q lit and Q' dark](assets/desktop-light.jpg)

| Dark theme, desktop | iPhone 13 (WebKit), dark theme |
|---|---|
| ![GateCraft in the dark theme on a 1280 px screen with the SR latch demo set](assets/desktop-dark.jpg) | ![GateCraft on an iPhone 13 screen: parts bin, simulation controls and the board](assets/phone-dark.jpg) |

Status: all three checkpoints and the optional story are built. Story 10 asks for one of a clock pulse, undo/redo or
a timing diagram; the bench has all three: Undo/Redo over whole-board snapshots, a **Clock** part that flips its
output every 5 ticks (`clockHalfTicks` in `js/config.js`), and a live **timing diagram** under the board with one square
wave per toggle, clock and LED over the last 40 ticks. The clock and the diagram both run inside the tick, so Pause
freezes them and Step moves them exactly one tick.

## User stories → tests

Every row is a test in [tests/test_05_gatecraft.py](../tests/test_05_gatecraft.py) (stories 1–7),
[tests/test_05_gatecraft_cp3.py](../tests/test_05_gatecraft_cp3.py) (stories 8, 9, 11, 12) or
[tests/test_05_gatecraft_history.py](../tests/test_05_gatecraft_history.py) (story 10, plus the clock, the timing
diagram, the clock and full adder demos and the first visit), run in Chromium at 1280, 768 and
360 px and in WebKit with the iPhone 13 profile. Any console error or warning fails the test.

| # | User story | Scope | Test | Status |
|---|---|---|---|---|
| 1 | Fixed-grid circuit workspace in pure SVG, no libraries | CP1 | `test_fixed_grid_workspace_renders` | ✅ |
| 2 | Place, drag and delete AND, OR, NOT, XOR, Toggle Input and LED Output | CP1 | `test_place_drag_delete_components` | ✅ |
| 3 | Wire an output pin to an input pin; delete a single wire on click | CP1 | `test_wire_output_to_input_and_delete_wire` | ✅ |
| 4 | HIGH and LOW visible on wires, pins and LEDs in real time | CP1 | `test_high_low_states_visible` | ✅ |
| 5 | Double-buffered tick loop with Play, Pause, Single-Step and tick speed | CP2 | `test_tick_loop_play_pause_step_speed` | ✅ |
| 6 | SR-Latch feedback without stack overflow or freezing | CP2 | `test_sr_latch_feedback_without_overflow` | ✅ |
| 7 | Deleting a gate removes every attached wire | CP1 | `test_deleting_gate_removes_its_wires` | ✅ |
| 8 | One-click demo preset | CP3 | `test_one_click_preset` | ✅ |
| 9 | JSON export and import, auto-save to localStorage | CP3 | `test_json_export_import_and_autosave` | ✅ |
| 10 | Optional: clock pulse, undo/redo or timing diagram | optional | `test_optional_clock_undo_or_timing_diagram`, `test_clock_pulse_flips_every_half_period_and_steps`, `test_timing_diagram_traces_inputs_clock_and_leds` | ✅ |
| 11 | Zero console errors across wiring, deletion and JSON import/export | core | `test_zero_console_errors_wiring_and_io` | ✅ |
| 12 | README documents the tick loop and JSON schema, with screenshots | core | `test_readme_documents_tick_loop_and_schema` | ✅ |

## Run it locally

From the repository folder run `python3 -m http.server 8000`, then open `http://localhost:8000/05-gatecraft/`.
ES modules do not load from `file://`; opened from disk the page says so instead of failing silently.

## How it is built

| File | Job |
|---|---|
| `js/config.js` | Every number and list: grid size, part footprint, tick-speed stops, drag threshold, the part types |
| `js/circuit.js` | Graph state: `parts` and `wires` maps, `add`, `move`, `remove`, `connect`, `disconnect`, `snapshot`, `restore`, change events |
| `js/sim.js` | `stepSimulation(circuit)`: every part reads the previous tick's wire values into `nextStates`, then all outputs and wires are written at once; a Clock part counts ticks instead of reading inputs |
| `js/timing.js` | `createTiming`: samples every toggle, clock and LED once per tick (`timingTicks` kept) and draws each as an SVG square wave |
| `js/history.js` | `createHistory`: undo and redo stacks of `circuit.snapshot()` copies; one entry per finished edit (a whole drag is one), input toggles excluded |
| `js/shapes.js` | Gate symbols as SVG paths and the pin positions the wires meet |
| `js/loop.js` | `createLoop`: the fixed-rate tick loop on animation frames with `play`, `pause`, `step` and `setSpeed` |
| `js/board.js` | Renders the grid, parts and wires, and paints HIGH / LOW after each tick |
| `js/interact.js` | Pointer dragging with grid snapping, pin-to-pin wiring, wire deletion, keyboard equivalents |
| `js/io.js` | The JSON file format: `toFile`, `check` (every rule an imported file must pass), `parse`, `download`, `readFile` |
| `data/presets.json` | The demo circuits, in the same format as an exported file |
| `app.js` | Wires the modules together, holds every UI string in `STRINGS`, connects Play, Pause, Step and the speed slider to the loop, and runs presets, export, import and auto-save |

HIGH is never shown by colour alone: a HIGH wire is solid and thicker, a LOW wire is dashed; a HIGH pin is filled, a
LOW pin is hollow; toggles and LEDs print `1` or `0`.

Keyboard: <kbd>Tab</kbd> to a part, arrow keys move it one cell, <kbd>W</kbd> starts a wire from its output, then on
the target part <kbd>Enter</kbd> (first free input), <kbd>1</kbd> or <kbd>2</kbd> picks the input. <kbd>Space</kbd>
flips a toggle, <kbd>U</kbd> removes the wires into a part, <kbd>Delete</kbd> deletes it, <kbd>Esc</kbd> cancels.
Anywhere on the page <kbd>P</kbd> plays or pauses, <kbd>S</kbd> steps one tick, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes and
<kbd>Ctrl</kbd>+<kbd>Y</kbd> (or <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd>) redoes; the speed slider takes arrow keys,
<kbd>Home</kbd> and <kbd>End</kbd>.

### The tick loop

`createLoop` in `js/loop.js` runs on `requestAnimationFrame`. Elapsed time is added to `owed`; each frame runs
`floor(owed / tickMs)` ticks, capped at `CONFIG.maxCatchUpTicks` so a slow frame or a background tab never queues a
burst. Each tick calls `stepSimulation`, which reads every input from the wire values the previous tick left, collects
all new outputs in `nextStates`, and only then writes outputs and wires. A gate never calls another gate, so a loop of
any length is one pass per tick and the call stack depth stays constant. Pause stops the clock; Step pauses and runs
exactly one tick; the slider picks a stop from `CONFIG.speeds` (1 to 50 ticks per second).

A toggle is a part too: flipping it changes its output on the next tick, and that value reaches the gates it drives on
the tick after. Stepping a NOR latch shows this: one tick for the toggle, one for Q', one for Q.

## JSON schema

Export, import, auto-save and the presets all use one format, written by `toFile` and checked by `check` in `js/io.js`:

```json
{
  "app": "gatecraft",
  "version": 1,
  "grid": { "cols": 48, "rows": 30 },
  "parts": [
    { "id": "p1", "type": "INPUT", "x": 2, "y": 4, "out": 1, "on": 1, "label": "S" },
    { "id": "p3", "type": "NOR", "x": 16, "y": 4, "out": 0, "on": 0, "label": "Q'" }
  ],
  "wires": [
    { "id": "w7", "from": "p1", "to": "p3", "pin": 0 }
  ]
}
```

| Field | Meaning and rule |
|---|---|
| `app`, `version` | Must be `"gatecraft"` and `1`; anything else is refused with a message naming the version |
| `grid` | Board size the file was saved on (informational; the board is fixed at 48 × 30) |
| `parts[].id` | `p` + digits, unique across parts and wires |
| `parts[].type` | One of `AND`, `OR`, `XOR`, `NOT`, `NAND`, `NOR`, `INPUT`, `LED`, `CLOCK`; a `CLOCK` has no inputs and flips its output every `clockHalfTicks` ticks (5, set in `js/config.js`) |
| `parts[].x`, `y` | Top-left grid cell; the 4 × 3 footprint must sit on the board and not overlap another part |
| `parts[].out` | Last output (0 or 1), so a latch keeps what it remembered across a reload |
| `parts[].on` | Toggle position (0 or 1); only read for `INPUT` |
| `parts[].label` | Optional text drawn above the part, at most 12 characters |
| `wires[].from`, `to`, `pin` | Output of part `from` into input `pin` (0-based) of part `to`; both parts must exist, `from` must have an output, and an input takes one wire |

Wire values are not stored: after a load each wire takes its driver's `out`. A file that breaks any rule is refused
whole, the status line says which part or wire failed, and the board is not touched. Auto-save writes the same object to
`localStorage` under `gatecraft.board.v1` a quarter second after each edit and when the page is hidden; on load a saved
board that still passes `check` is restored.

## The two questions

**1. Two ticks of an SR latch through `stepSimulation`, and what a single buffer would break.**
Load the SR latch demo: `p1` is S, `p2` is R, `p3` is the NOR for Q' (inputs: S on pin 0, Q on pin 1), `p4` is the NOR
for Q (inputs: Q' on pin 0, R on pin 1). It loads settled with `p3.out = 1`, `p4.out = 0`. Flip S: on the next tick
`p1.out` becomes 1 and wire `w7` (S into `p3`) carries 1. Then:

- Tick A. `stepSimulation` builds `index = circuit.inputIndex()` and fills `nextStates` from the wires as they are now.
  `p3` reads `w7 = 1` and `w10 = 0` (Q), so `nextStates.get("p3") = NOR(1, 0) = 0`. `p4` reads `w9 = 1` (the old Q')
  and `w8 = 0`, so `nextStates.get("p4") = 0`. Only after the loop are outputs written: `p3.out = 0`, then every wire
  copies its driver, so `w9` and `w11` become 0.
- Tick B. `p4` now reads `w9 = 0` and `w8 = 0`, so `nextStates.get("p4") = 1`; `p3` reads `w7 = 1`, `w10 = 0` and
  stays 0. The write pass sets `p4.out = 1` and `w10`, `w12` to 1: Q is set. One more tick carries `w12` into the Q
  LED (`p6`); after that nothing changes, `stepSimulation` returns `false` and the board is not repainted.

If wires were updated as each gate was evaluated, the answer would depend on the order of `circuit.parts`: when `p3` is
evaluated before `p4`, `p4` would see the new Q' in the same tick and the latch would settle in one pass, but in the
other order it would take two. Released from the forbidden state (both outputs low), the two NORs would no longer flip
together tick after tick; whichever was evaluated first would win. Step would stop meaning "one tick", and a saved
board would behave differently after a reload reorders the map. There is still no recursion either way: no gate ever
calls another gate.

**2. Deleting a gate with three wires, and ids after an import.**
`removeSelected` in `js/interact.js` cancels a wire that was being drawn from that gate, then calls `circuit.remove(id)`.
`remove` collects every wire whose `from` or `to` is the gate, deletes those three ids from `wires`, deletes the part
from `parts`, and emits `{ kind: "remove", part, wires }`. In `js/board.js` that event removes the part's `<g>` and each
wire's `<g>` from the SVG, deletes them from `partEls` and `wireEls`, and repaints, so input pins that lost their wire
read LOW. The selection is cleared, the part and wire counters update, the status line says "Deleted … and 3 wires
attached to it.", and auto-save writes the new board. No wire can still name the deleted gate, so the next tick never
looks it up.

Ids come from one counter, `seq`, shared by parts (`p…`) and wires (`w…`). `check` refuses a file with a repeated id,
and `circuit.restore` sets `seq` to one past the highest number in any imported id. Import a file whose ids end at
`w44` and the next part you place is `p45`; `test_json_export_import_and_autosave` checks exactly that.

## Assumptions

- An input pin takes one driver. Wiring a second output into the same input replaces the old wire; an output can fan
  out to any number of inputs.
- "Delete individual wires on click": a click (or a tap that does not turn into a scroll) on a wire deletes it.
  Hovering a wire highlights it first.
- "A 2-gate SR-Latch" needs a gate that inverts an OR or an AND, so the parts bin adds NAND and NOR next to the six
  parts the brief names. A latch can also be built from two OR and two NOT gates.
- The simulation runs on page load at 10 ticks per second; Step pauses it first.
- A NOR latch that starts with both inputs LOW and both outputs LOW oscillates until S or R is set, as the real
  circuit would; the loop keeps ticking through it.
- A preset or an import replaces the whole board; Undo brings the old one back.
- Undo covers edits (add, move, wire, delete, clear, demo, import). Flipping a toggle input is using the circuit, so it
  is not an undo step. History lives in memory and starts fresh on each page load.
- A first visit (nothing saved in this browser) opens on the SR latch demo so the bench is never blank on arrival.
  `?blank` in the address opens an empty board instead.
- "Export and import as JSON files": export downloads `gatecraft-circuit.json`; import reads a file picked from disk.
