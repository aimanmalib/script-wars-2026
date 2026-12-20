// Every number and storage key CadenceLock uses. Change behaviour here, not in the modules.
export const CONFIG = {
  enrollSamples: 3,          // repetitions needed to build a profile
  minLength: 4,              // shortest passphrase (needs at least 3 gaps to have a rhythm)
  maxLength: 40,
  tolerance: { min: 5, max: 60, step: 1, initial: 25 }, // % deviation allowed; pass mark = 100 - tolerance
  minGapMs: 60,              // a gap is never judged against less than this, so very fast pairs are not over-penalised
  chartFloorMs: 400,         // the tallest bar is at least this many ms, so short phrases do not look jumpy
  historySize: 5,
  defaultMode: "strict",     // "strict" (raw milliseconds) or "normalized" (relative speed)
  forgetConfirmMs: 4000,     // the Re-enroll button needs a second press within this window
  keys: {
    profile: "cadencelock.profile.v1",
    history: "cadencelock.history.v1",
    settings: "cadencelock.settings.v1",
  },
};
