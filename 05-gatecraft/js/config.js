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
};
