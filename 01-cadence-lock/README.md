# CadenceLock (Lite)

**Live:** https://aimanmalib.github.io/script-wars-2026/01-cadence-lock/ · Brief: [docs/brief/01-cadence-lock.md](../docs/brief/01-cadence-lock.md)

A keystroke rhythm authenticator. You type a passphrase three times to enroll; the page averages the gaps between
your keys into a profile in `localStorage`. To unlock, you type it again: the right words in the wrong rhythm are
denied. A tolerance slider sets how strict the check is, a cadence strip shows every enrolled gap beside the gap you
typed, and the last five attempts stay in an Attempt History.

![CadenceLock on a 1280 px screen, light theme, after an unlock attempt: the verdict with its match percentage and the cadence strip of enrolled and typed gaps](assets/desktop-light.jpg)

| Dark theme, desktop | iPhone 13 (WebKit), dark theme |
|---|---|
| ![CadenceLock in the dark theme on a 1280 px screen](assets/desktop-dark.jpg) | ![CadenceLock on an iPhone 13 screen](assets/phone-dark.jpg) |

## User stories → tests

Every row is a test in [tests/test_01_cadence_lock.py](../tests/test_01_cadence_lock.py), run in Chromium at
1280, 768 and 360 px and in WebKit with the iPhone 13 profile. Any console error or warning fails the test. The
tests replace the page's `performance.now()` with a clock they set before each key, so every interval is exact.

| # | User story | Scope | Test | Status |
|---|---|---|---|---|
| 1 | Enroll a passphrase over 3 repetitions and keep the rhythm profile in localStorage | core | `test_enroll_three_repetitions_persists_profile` | ✅ |
| 2 | Inter-key latencies from `performance.now()`, ignoring `event.repeat` | core | `test_intervals_use_performance_now_and_ignore_repeat` | ✅ |
| 3 | Pasting blocked in both the enrollment and the verification input | core | `test_paste_blocked_in_both_inputs` | ✅ |
| 4 | Backspace and clearing never misalign the timestamps | core | `test_backspace_and_clear_keep_timestamps_in_sync` | ✅ |
| 5 | A tolerance slider that changes how strict verification is | core | `test_tolerance_slider_changes_strictness` | ✅ |
| 6 | Expected vs. actual beat bars during and after each attempt | core | `test_cadence_bars_show_expected_vs_actual` | ✅ |
| 7 | Accessible Unlocked / Denied feedback with a similarity percentage | core | `test_unlock_denied_feedback_with_percentage` | ✅ |
| 8 | Responsive and keyboard-accessible layout | core | `test_responsive_and_keyboard_accessible` | ✅ |
| 9 | Optional: Normalized Rhythm Mode / Strict Millisecond Mode toggle (built) | optional | `test_optional_normalized_vs_strict_mode` | ✅ |
| 10 | Optional: Attempt History of the last 5 attempts with their scores (built) | optional | `test_optional_attempt_history_last_five` | ✅ |
| 11 | Zero console errors through the whole flow | core | `test_zero_console_errors_full_flow` | ✅ |
| 12 | README explains the similarity algorithm, with screenshots; site deployed | core | `test_readme_documents_algorithm_and_screenshot` | ✅ |

## Run it locally

From the repository folder run `python3 -m http.server 8000`, then open `http://localhost:8000/01-cadence-lock/`.
ES modules do not load from `file://`; opened from disk the page says so instead of failing silently.

Keyboard: <kbd>Enter</kbd> records a sample or checks an attempt, <kbd>Esc</kbd> clears the field, <kbd>Tab</kbd>
reaches every control, and the arrow keys move the tolerance slider.

## How the similarity algorithm works

The code is split into small modules in [`js/`](js/): `config.js` (every number and storage key), `keys.js`
(keystroke capture), `rhythm.js` (pure maths: intervals, profile, score), `chart.js` (the cadence strip) and
`history.js`. [`app.js`](app.js) wires them together and holds the interface text.

1. **Capture.** `trackInput()` in `js/keys.js` keeps one `performance.now()` timestamp per character in the field.
   `getIntervals()` (the brief's pattern) turns the timestamps into gaps between consecutive keys.
2. **Profile.** Each of the three enrollment samples is a list of gaps; `averageProfile()` takes the mean of each gap.
   The profile stores those means and a SHA-256 hash of the passphrase (`hashPhrase()`), never the text itself.
3. **Per-gap score.** `gapScore(expected, actual)` = `1 − |actual − expected| / max(expected, minGapMs)`, floored at
   0. An exact gap scores 1; a gap off by 100% or more scores 0. `minGapMs` (60 ms) stops very fast key pairs from
   being judged against a few milliseconds.
4. **Similarity.** `scoreAttempt()` averages the gap scores and reports it as a percentage with one decimal.
5. **Decision.** The attempt unlocks when the passphrase hash matches and `similarity ≥ 100 − tolerance`. Each gap
   is also marked within or outside tolerance, which colours its bar.
6. **Normalized mode.** `normalize()` rescales the typed gaps so their total equals the enrolled total before
   scoring. Typing the whole phrase twice as slowly keeps the same proportions and scores 100%; changing tempo
   halfway through does not.

### Question 1: 5 letters, Backspace twice, then Shift for a capital

The `keydown` listener in `trackInput()` only notes the time (`keyTime = performance.now()`) for a key whose
`e.key` is one character, so Shift, CapsLock and other modifiers never produce a timestamp. A held key arrives with
`event.repeat` set and is cancelled with `preventDefault()`, so it adds neither a character nor a timestamp.

The timestamps are reconciled with the text in the `input` listener, not counted from keys:

- one character added at the end → `stamps.push(keyTime)`;
- text shortened from the end (Backspace, select-all and delete, clearing) → `stamps.length = value.length`;
- anything else (an edit in the middle, autocorrect) → the attempt is cleared and you are told why.

So after `c a d e n`, two Backspaces leave `cad` and three timestamps; Shift+E adds one timestamp, taken when the E
key went down, and the field and the array both hold 4 entries. The two deleted keys leave no gap behind: the gap
between `d` and `E` is measured from `d`. `test_backspace_and_clear_keep_timestamps_in_sync` types exactly this.

### Question 2: saved gap 200 ms, typed 300 ms

`gapScore(200, 300)` = `1 − |300 − 200| / max(200, 60)` = `1 − 100 / 200` = **0.5, so 50%** for that gap. As the only
gap, `scoreAttempt([200], [300], …)` returns `similarity: 50` (the last test checks this call).

The slider does not change the score; it moves the pass mark. At the default tolerance of 25% the pass mark is
75%, so the 50% gap is drawn red ("outside tolerance") and an attempt averaging 50% is denied. Drag the slider to
50% and the pass mark drops to 50%: the same gap turns green and the attempt unlocks. Moving the slider re-scores
the last attempt on screen ("Re-scored at 50% tolerance"); the Attempt History keeps the tolerance each attempt
was judged at. In Normalized mode the 300 ms is first scaled by `normalize()`, so the result depends on the other gaps.

## Design decisions

- The cadence strip is the centre of the page: hollow bars are the enrolled gaps, solid bars the typed ones, green
  within tolerance and red outside it, with the two keys of each gap under its bars (on narrow screens, the key that closes the gap). Each column also carries a
  screen-reader sentence ("Gap 3, d to e: enrolled 90 ms, typed 95 ms, within tolerance").
- The result is an `<output>` live region with a word (Unlocked / Access denied), a percentage and a lock icon, so
  colour is never the only signal. The lock opens on success and shakes on denial; both stop under
  `prefers-reduced-motion`.
- Re-enroll needs a second press within 4 seconds instead of a confirm dialog.
- Strict mode is the default because the brief's core is millisecond timing; the mode and tolerance persist.

## Assumptions

- "3 consecutive times": a sample with different text is not counted (you are told to retype it), and earlier
  samples are kept. All three samples must be the same passphrase.
- "Block copy-paste": paste and drop are blocked, and so are copy and cut from these fields.
- The shortest passphrase is 4 characters (3 gaps), the longest 40; both are in `config.js`.

## Known limits

- The profile lives in this browser's `localStorage`; it is a timing demo, not a security boundary. The passphrase
  is stored only as a hash.
- On touch keyboards some systems batch or autocorrect keys; autocorrect is turned off on the fields, and any
  replacement that is not a plain append or delete-from-end clears the attempt.
