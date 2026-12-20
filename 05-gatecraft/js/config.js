// Every number and list the workbench uses. Change the board, timing or parts here; the code only reads this file.
export const CONFIG = {
  cell: 20,            // px per grid cell; every part snaps to this grid
  cols: 48,            // fixed board: 48 x 30 cells = 960 x 600 px
  rows: 30,
  partW: 4,            // part footprint in cells (80 x 60 px)
  partH: 3,
  slotStepX: 6,        // new parts go into the first free slot of this lattice
  slotStepY: 4,
  slotOrigin: 2,
  speeds: [1, 2, 5, 10, 20, 50], // tick-speed slider stops, in ticks per second
  speedIndex: 3,       // starting stop: 10 ticks per second
  playing: true,       // the loop runs on page load; Pause stops it, Step runs one tick
  maxCatchUpTicks: 5,  // after a slow frame, run at most this many ticks at once
  dragThreshold: 4,    // px a pointer must travel before a press becomes a drag
  pinHit: 12,          // px radius of a pin's invisible hit circle
  wireHit: 14,         // px width of a wire's invisible hit stroke
  storageKey: "gatecraft.board.v1", // localStorage key of the auto-saved board
  autosaveMs: 250,     // wait this long after the last edit before auto-saving
  exportName: "gatecraft-circuit.json",
  maxImportBytes: 200000, // larger files are refused before they are read
  maxLabel: 12,        // longest part label an imported file may carry
  revokeMs: 1000,      // keep an export's object URL alive this long after the download starts
  presets: "data/presets.json", // the one-click demo circuits
  firstVisitPreset: "sr-latch", // a first visit (nothing saved yet) opens on this demo; "" opens an empty board
  blankParam: "blank",  // ?blank in the address opens an empty board even on a first visit
  historyLimit: 100,   // undo steps kept
  timingTicks: 40,     // the timing diagram shows the last 40 ticks
  timingRowH: 28,      // px per timing diagram row
  timingLabelW: 64,    // px kept for the row names on the left of the timing diagram
  clockHalfTicks: 5,   // a Clock part flips its output every 5 ticks: one full cycle per second at 10 ticks/s
};

/** Part types: inputs = input pin count, output = has an output pin. Order = order of the parts bin. */
export const PARTS = {
  AND: { inputs: 2, output: true },
  OR: { inputs: 2, output: true },
  XOR: { inputs: 2, output: true },
  NOT: { inputs: 1, output: true },
  NAND: { inputs: 2, output: true },
  NOR: { inputs: 2, output: true },
  INPUT: { inputs: 0, output: true },
  LED: { inputs: 1, output: false },
  CLOCK: { inputs: 0, output: true },
};
