// Every number, colour list and storage key PixelReplay uses. Change behaviour here, not in the modules.
export const CONFIG = {
  size: 16,                  // cells per side (16 x 16 = 256)
  palette: ["#181818", "#ffffff", "#ff2f00", "#ff8a00", "#ffd23f", "#3bb273",
            "#0f8b8d", "#1f5eff", "#7b4bff", "#ff5fa2", "#8a5a3b", "#9aa0a6"],
  initialColor: "#ff2f00",
  undoLimit: 500,            // oldest undo steps beyond this are dropped
  logLimit: 4000,            // replay log entries; older ones are merged so the end result never changes
  replay: {
    speeds: [1, 2, 4],
    cellMs: 45,              // one cell at 1x
    strokeGapMs: 220,        // pause between two recorded actions at 1x
  },
  saveDelayMs: 250,          // auto-save debounce
  clearConfirmMs: 4000,      // Clear Board needs a second press within this window
  export: { scale: 32, name: "pixelreplay.png" }, // 16 x 32 = 512 px PNG
  key: "pixelreplay.state.v1",
};
