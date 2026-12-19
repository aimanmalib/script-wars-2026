# LogStream 50K (Lite)

**Live:** https://aimanmalib.github.io/script-wars-2026/04-logstream-50k/ · Brief: [docs/brief/04-logstream-50k.md](../docs/brief/04-logstream-50k.md)

A browser log inspector: 50,000 server logs on load, 25 more every second, level filters, keyword or regex search
with Next / Previous match, and sticky auto-scroll. However long the list gets, the page never holds more than 60
`.log-row` elements.

![LogStream on a 1280 px screen, light theme, with a search for "timeout" and the current match highlighted](assets/desktop-light.jpg)

| Dark theme, desktop | iPhone 13 (WebKit), dark theme |
|---|---|
| ![LogStream in the dark theme on a 1280 px screen](assets/desktop-dark.jpg) | ![LogStream on an iPhone 13 screen with the Jump to Latest button showing](assets/phone-dark.jpg) |

## User stories → tests

Every row is a test in [tests/test_04_logstream_50k.py](../tests/test_04_logstream_50k.py), run in Chromium at
1280, 768 and 360 px and in WebKit with the iPhone 13 profile. Any console error or warning fails the test.

| # | User story | Scope | Test | Status |
|---|---|---|---|---|
| 1 | Load 50,000 logs and stream 25 per second without freezing the UI thread | CP1 | `test_load_50k_and_stream_25_per_second` | ✅ |
| 2 | `.log-row` count stays ≤ 60 during load, scrolling and filtering | CP1 | `test_log_row_count_never_exceeds_60` | ✅ |
| 3 | Virtual scrolling with an accurate scrollbar and no row overlap or drift | CP1 | `test_virtual_scroll_height_without_drift` | ✅ |
| 4 | Sticky auto-scroll that pauses when you scroll up, with a "Jump to Latest" button | CP2 | `test_sticky_autoscroll_and_jump_to_latest` | ✅ |
| 5 | Level filter (INFO, WARN, ERROR, DEBUG) over history and incoming logs | CP2 | `test_level_filter_history_and_live` | ✅ |
| 6 | Live keyword search with a match count and highlighted matches | CP2 | `test_keyword_search_count_and_highlight` | ✅ |
| 7 | Next Match / Previous Match jump the viewport to the matching line | CP2 | `test_next_previous_match_jumps_viewport` | ✅ |
| 8 | Live stats (Total Logs, Filtered Count, Rendered DOM Nodes) and Pause/Resume | CP1 | `test_stats_bar_and_pause_resume` | ✅ |
| 9 | Optional: regex search with invalid-pattern handling, and a canvas error-rate sparkline (both built) | optional | `test_optional_regex_or_sparkline` | ✅ |
| 10 | Zero console errors and bounded memory during extended streaming | core | `test_zero_console_errors_extended_stream` | ✅ |
| 11 | README documents the virtualization, with screenshots, and the site is live | core | `test_readme_documents_virtualization` | ✅ |

## Run it locally

From the repository folder run `python3 -m http.server 8000`, then open `http://localhost:8000/04-logstream-50k/`.
ES modules do not load from `file://`; opened from disk the page says so instead of failing silently.

Keyboard: <kbd>/</kbd> focuses search, <kbd>Enter</kbd> / <kbd>Shift</kbd>+<kbd>Enter</kbd> go to the next / previous
match, <kbd>P</kbd> pauses or resumes the stream, <kbd>End</kbd> jumps to the latest log.

## How the virtualization works

The code is split into small modules in [`js/`](js/): `config.js` (every number: row height, row cap, rate),
`generator.js` (the log source), `store.js` (all logs, the filtered view, match indices), `viewport.js` (the virtual
list), `search.js` (matching and highlighting) and `sparkline.js`. [`app.js`](app.js) wires them together.

- **Spacer.** `#spacer` is `view.length × rowHeight` pixels tall, so the native scrollbar is exact. Rows sit in one
  `#window` element that is moved with `transform: translateY(start × rowHeight)` (`will-change: transform`).
- **Window maths.** `getVisibleRange()` in `js/viewport.js` is the brief's formula: `start = floor(scrollTop / rowHeight) −
  overscan`, plus `visibleCount = ceil(viewportHeight / rowHeight) + 2 × overscan`, then capped at `maxRows` (60).
- **Batching.** Scroll events and incoming logs only mark the view dirty; `render()` runs once per
  `requestAnimationFrame`. The stream timer emits whatever logs are due, so 25 per second holds even if timers are late.
- **Safe text.** Every cell is written with `textContent`. Highlights are built by `paintMatches()` from text nodes
  and `<mark>` elements, so a log line containing `<script>` is shown as text and never parsed.
- **Memory.** `store.add()` drops the oldest logs once `maxLogs` (200,000) is passed and shifts the view and match
  indices with them, so a stream left open for hours keeps a bounded array.

### Question 1: how are `.log-row` elements updated, and how is the 60 cap guaranteed?

A fixed pool. `createViewport()` keeps a `pool` array of row elements, created on demand and never more than
`visibleCount`, which `getVisibleRange()` caps at `CONFIG.maxRows` (60). On each frame `render()` refills the first
`count` pool rows with `fill(row, log, index)` (four `textContent` writes plus the highlight) and removes any extra
pool rows from the document. Nodes are reused, never re-created per scroll.

Zooming out makes the viewport taller in CSS pixels, so the cap matters there. Two things hold it: the log pane's
height is clamped in CSS to at most 40 rows (`calc(var(--row) * 40)`), so 40 + 2 × 5 overscan = 50 rows; and even
if the pane were taller, `Math.min(maxRows, …)` stops the pool at 60. `test_log_row_count_never_exceeds_60` watches
the document with a `MutationObserver` from first paint, scrolls, filters, searches and resizes the window to 3000 px
tall, and checks the largest count ever seen.

### Question 2: user scroll versus auto-scroll, and Next Match with a level filter

Every scroll the code makes goes through `setTop()`, which records the resulting position in `expected`. The `scroll`
listener compares `scrollTop` with `expected`: a match means the code moved it; anything else is the user. If the
user moved up, `setPinned(false)` stops auto-scroll and shows **Jump to Latest**; if they scroll back to the bottom,
it pins again. A `wheel` event with `deltaY < 0` and the ArrowUp / PageUp / Home keys unpin even before the browser
scrolls, so the pause is immediate. While pinned, `glide()` eases toward the newest row on each frame (a straight
jump under `prefers-reduced-motion`).

The level filter builds `store.view`, an array holding only the logs that pass it, and search records
`store.matches` as indices into that filtered view, not into all logs. So for **Next Match**, `step()` takes the next
entry in `store.matches` and `jumpTo(index)` sets `scrollTop = index × rowHeight − (clientHeight − rowHeight) / 2`,
clamped to the scroll range, which centres the line. Because the index is already a filtered position, the same
formula is right whatever levels are on. New logs append to `view` and `matches` as they arrive, so the count and
navigation include live lines.

## Design decisions

- The log pane is a dark terminal in both colour schemes: it is where developers already read logs, and the level
  colours keep at least 4.5:1 contrast on it. The rest of the page follows the light or dark system setting.
- Fixed 24 px rows, set once in `config.js` and written to the `--row` CSS variable, so CSS and scroll maths never
  disagree.
- Next Match starts from the top row on screen, so the first press lands on the next match below what you see.
- The level toggles share one delegated click listener; the match count is a polite live region; stats are not, so
  a screen reader is not flooded 25 times a second.

## Assumptions

- The brief names a "provided starter generator.js" but the task page links no file, so `js/generator.js` produces
  the same stream (50,000 logs, then 25 per second, four levels) from a fixed seed. It exposes `loadInitial`, `start`
  and `stop`, so a provided generator can replace it (decision D9 in [docs/DECISIONS.md](../docs/DECISIONS.md)).
- "Rendered DOM Nodes" is read as the number of `.log-row` elements in the document at that moment.

## Known limits

- Browsers cap element height (about 33 million px in Chromium); at 24 px rows that is over a million logs, well
  above the 200,000 kept.
- Long messages are cut with an ellipsis rather than wrapped, which fixed-height rows require.
