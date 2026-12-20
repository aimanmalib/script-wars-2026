// Pure timing maths: intervals, the enrolled profile and the similarity score. No DOM, so it is tested directly.

/** Inter-key flight times from keystroke timestamps (the brief's getIntervals). */
export function getIntervals(timestamps) {
  const deltas = [];
  for (let i = 1; i < timestamps.length; i++) deltas.push(timestamps[i] - timestamps[i - 1]);
  return deltas;
}

const round1 = (n) => Math.round(n * 10) / 10;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

/** Mean of each gap across the enrolment samples (all samples have the same length). */
export function averageProfile(samples) {
  return samples[0].map((_, i) => round1(sum(samples.map((s) => s[i])) / samples.length));
}

/** Rescales an attempt to the enrolled tempo: same total time, same proportions. */
export function normalize(actual, expected) {
  const total = sum(actual);
  if (!total) return actual.slice();
  const k = sum(expected.slice(0, actual.length)) / total;
  return actual.map((a) => a * k);
}

/** 1 when the gap matches exactly, falling linearly to 0 at a 100 % deviation. */
export function gapScore(expected, actual, minGapMs) {
  return Math.max(0, 1 - Math.abs(actual - expected) / Math.max(expected, minGapMs));
}

/**
 * Scores an attempt against the profile.
 * similarity = mean gap score × 100 (one decimal). The attempt unlocks when similarity >= 100 - tolerance.
 * Works on a prefix too (live typing): only the gaps typed so far are compared.
 */
export function scoreAttempt(expected, actual, { mode, tolerance, minGapMs }) {
  const passMark = 100 - tolerance;
  const typed = actual.slice(0, expected.length);
  const compared = mode === "normalized" ? normalize(typed, expected) : typed;
  const gaps = compared.map((c, i) => {
    const score = gapScore(expected[i], c, minGapMs);
    return { expected: expected[i], actual: typed[i], compared: round1(c), score, within: (1 - score) * 100 <= tolerance + 1e-9 };
  });
  const similarity = gaps.length ? round1((sum(gaps.map((g) => g.score)) / gaps.length) * 100) : 0;
  const complete = gaps.length === expected.length && expected.length > 0;
  return { similarity, passMark, complete, unlocked: complete && similarity >= passMark, gaps };
}

/** SHA-256 hex of the passphrase, so the profile never stores the text itself. */
export async function hashPhrase(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
