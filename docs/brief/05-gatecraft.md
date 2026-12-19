# Brief 05: GateCraft (Lite)

- Source: https://geekhaven-scriptwars-2026.vercel.app/tasks/gatecraft
- Fetched: 2026-12-19 18:55:43 UTC (rendered page text, copied as published)
- Level: Difficult · Points: 400 (CP1 150, CP2 150, CP3 100)
- Mission folder: `05-gatecraft/` · Tests: `tests/test_05_gatecraft.py`

## User stories → tests

| # | User story (verbatim) | Scope | Test |
|---|---|---|---|
| 1 | Render a clean fixed-grid circuit workspace using pure DOM/SVG or HTML5 Canvas (no external libraries). | CP1 | `test_fixed_grid_workspace_renders` |
| 2 | Support placing, dragging, and deleting AND, OR, NOT, XOR, Toggle Input, and LED Output components. | CP1 | `test_place_drag_delete_components` |
| 3 | Allow users to connect an output pin to an input pin with a visible wire and delete individual wires on click. | CP1 | `test_wire_output_to_input_and_delete_wire` |
| 4 | Visually distinguish HIGH (1) and LOW (0) signal states on wires, pins, and LEDs in real time. | CP1 | `test_high_low_states_visible` |
| 5 | Execute a double-buffered tick simulation loop with Play, Pause, Single-Step, and adjustable tick speed. | CP2 | `test_tick_loop_play_pause_step_speed` |
| 6 | Successfully build and simulate a feedback circuit (e.g., an SR-Latch) without stack overflow or freezing. | CP2 | `test_sr_latch_feedback_without_overflow` |
| 7 | Cleanly delete all attached wires whenever a gate is removed from the board. | CP1 | `test_deleting_gate_removes_its_wires` |
| 8 | Include at least 1 one-click demo preset (e.g., Half Adder or SR-Latch) for instant verification. | CP3 | `test_one_click_preset` |
| 9 | Export and import circuits as JSON files, plus auto-save the current workspace to localStorage. | CP3 | `test_json_export_import_and_autosave` |
| 10 | (Optional) Add a Clock Pulse component, Undo/Redo, or a live square-wave Timing Diagram. | optional | `test_optional_clock_undo_or_timing_diagram` |
| 11 | Validate zero console errors across wiring, deletion, and JSON import/export. | core | `test_zero_console_errors_wiring_and_io` |
| 12 | Document your tick-based simulation loop and JSON schema, include screenshots or a short screen recording in the README, and deploy the live site. | core | `test_readme_documents_tick_loop_and_schema` |

## Brief text (verbatim)

```text
TASK_05 — GATECRAFT.JS
DIFFICULT
HTML
CSS
JAVASCRIPT
SVG / CANVAS
SIMULATION
400 POINTS (CHECKPOINT 1: 150 PTS • CHECKPOINT 2: 150 PTS • CHECKPOINT 3: 100 PTS)
GATECRAFT (LITE) — DIGITAL LOGIC SIMULATOR

Architect an interactive fixed-grid digital logic simulator in Vanilla JavaScript where users place and wire logic gates, simulate feedback circuits like an SR-Latch without stack overflows, and save/load their circuits as JSON.

Checkpoint 1: 150 PTS — Workspace & Wiring
Checkpoint 2: 150 PTS — Feedback-Safe Tick Engine
Checkpoint 3: 100 PTS — Save, Load & Preset
01_GOALS.TXT
Build an interactive 2D node-and-wire workspace using pure DOM/SVG or HTML5 Canvas (no graph libraries).
Design a double-buffered tick-based simulation loop that handles stateful feedback circuits (like an SR-Latch) without infinite recursion.
Manage directed graph state (nodes, input/output pins, and wires) cleanly in Vanilla JavaScript.
Implement full circuit serialization and deserialization using JSON and localStorage.
02_REQUIREMENTS.TXT

You should create a browser-based digital circuit workbench on a fixed-size grid canvas/board using Vanilla JavaScript. The application should have the following features:

CHECKPOINT 1 (150 PTS) — WORKSPACE & WIRING

Place, drag, wire (click output pin → click input pin), and delete AND, OR, NOT, XOR, Toggle Input, and LED Output components on a fixed grid, visually distinguishing HIGH (1) and LOW (0) states on wires, pins, and LEDs.

CHECKPOINT 2 (150 PTS) — FEEDBACK-SAFE TICK ENGINE

Execute a discrete tick-based simulation loop (with Play, Pause, Single-Step, and Tick Speed controls) so stateful feedback loops—such as a 2-gate SR-Latch or Clocked Oscillator—simulate reliably without triggering Maximum call stack size exceeded.

CHECKPOINT 3 (100 PTS) — SAVE, LOAD & PRESET

Export and re-import circuits as JSON files, auto-save the current board to localStorage, and include at least 1 working preset button (e.g., "Load Half Adder" or "Load SR-Latch").

03_TECHNICAL_DETAILS.MD

For this project, you must build the rendering, wiring, and simulation engine strictly in Vanilla HTML, CSS, and JavaScript—no Fabric.js, Konva, React Flow, or graph libraries.

Do NOT evaluate gates using naive recursive getOutput() calls, as any feedback loop will immediately trigger Maximum call stack size exceeded.

Instead, use a double-buffered tick evaluation loop where every gate reads from the previous tick's wire states and writes to the next tick's state:

TERMINAL · JAVASCRIPT
COPY
function stepSimulation(gates, wires) {
  const nextStates = new Map();
  for (const gate of gates) {
    const inputs = gate.inputPinIds.map((pinId) => wires.get(pinId)?.value ?? 0);
    nextStates.set(gate.id, evaluateGate(gate.type, inputs));
  }
  for (const [gateId, outputVal] of nextStates) {
    propagateFromGate(gateId, outputVal, wires);
  }
}

Ensure deleting a gate also cleanly removes all connected wires so no dangling references remain in the simulation graph.

04_TECH_STACK.TXT
HTML5: Fixed-grid workspace using <svg> + DOM nodes or HTML5 <canvas>, with toolbar and simulation controls.
CSS3: Crisp dark-mode IDE layout with clear visual state indicators for HIGH (1) vs. LOW (0) signals.
JavaScript (ES6+): Double-buffered tick simulation, Pointer Events, graph state management, and JSON / localStorage persistence.
05_README_QUESTIONS.MD
Include screenshots or a short screen recording of what you built in your repository's README.md, and answer the questions below (referencing your actual functions and code):
QUESTION 01

Open your stepSimulation function and walk me through two ticks of an SR-Latch using your actual variables. What would break in your code if you updated the wire values directly instead of using a second buffer?

QUESTION 02

When I delete a gate that has 3 wires attached, show me everything you clean up in your state and on the screen. Also, after I import a saved JSON file and place a new gate, how do you stop its ID from clashing with the imported ones?

USER_STORIES.CHK
0/12 DONE
Render a clean fixed-grid circuit workspace using pure DOM/SVG or HTML5 Canvas (no external libraries).
Support placing, dragging, and deleting AND, OR, NOT, XOR, Toggle Input, and LED Output components.
Allow users to connect an output pin to an input pin with a visible wire and delete individual wires on click.
Visually distinguish HIGH (1) and LOW (0) signal states on wires, pins, and LEDs in real time.
Execute a double-buffered tick simulation loop with Play, Pause, Single-Step, and adjustable tick speed.
Successfully build and simulate a feedback circuit (e.g., an SR-Latch) without stack overflow or freezing.
Cleanly delete all attached wires whenever a gate is removed from the board.
Include at least 1 one-click demo preset (e.g., Half Adder or SR-Latch) for instant verification.
Export and import circuits as JSON files, plus auto-save the current workspace to localStorage.
(Optional) Add a Clock Pulse component, Undo/Redo, or a live square-wave Timing Diagram.
Validate zero console errors across wiring, deletion, and JSON import/export.
Document your tick-based simulation loop and JSON schema, include screenshots or a short screen recording in the README, and deploy the live site.
```
