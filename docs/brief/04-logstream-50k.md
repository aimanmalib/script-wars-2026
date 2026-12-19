# Brief 04: LogStream 50K (Lite)

- Source: https://geekhaven-scriptwars-2026.vercel.app/tasks/logstream-50k
- Fetched: 2026-12-19 18:55:39 UTC (rendered page text, copied as published)
- Level: Moderate · Points: 200 (CP1 100, CP2 100)
- Mission folder: `04-logstream-50k/` · Tests: `tests/test_04_logstream_50k.py`

## User stories → tests

| # | User story (verbatim) | Scope | Test |
|---|---|---|---|
| 1 | Load 50,000 initial logs and stream 25 new logs per second without freezing the UI thread. | CP1 | `test_load_50k_and_stream_25_per_second` |
| 2 | Strictly maintain document.querySelectorAll('.log-row').length <= 60 during load, scrolling, and filtering. | CP1 | `test_log_row_count_never_exceeds_60` |
| 3 | Implement smooth virtual scrolling with accurate scrollbar height and zero row overlap or drift. | CP1 | `test_virtual_scroll_height_without_drift` |
| 4 | Support sticky auto-scroll that pauses immediately when the user scrolls up and displays a "Jump to Latest" button. | CP2 | `test_sticky_autoscroll_and_jump_to_latest` |
| 5 | Filter logs by severity level (INFO, WARN, ERROR, DEBUG) cleanly against both historical and incoming logs. | CP2 | `test_level_filter_history_and_live` |
| 6 | Support live keyword search with match count display and highlighted matches. | CP2 | `test_keyword_search_count_and_highlight` |
| 7 | Implement "Next Match" and "Previous Match" navigation that jumps the virtual viewport directly to the matching log line. | CP2 | `test_next_previous_match_jumps_viewport` |
| 8 | Display live stats (Total Logs, Filtered Count, and Rendered DOM Nodes) plus a Pause/Resume stream button. | CP1 | `test_stats_bar_and_pause_resume` |
| 9 | (Optional) Add Regex search support (with invalid-regex error handling) or a live Canvas error-rate sparkline. | optional | `test_optional_regex_or_sparkline` |
| 10 | Ensure zero console errors and clean memory management during extended streaming. | core | `test_zero_console_errors_extended_stream` |
| 11 | Document your virtualization approach, include screenshots or a short screen recording in the README, and deploy the live site. | core | `test_readme_documents_virtualization` |

## Brief text (verbatim)

```text
TASK_04 — LOGSTREAM_50K.JS
MODERATE
HTML
CSS
JAVASCRIPT
VIRTUALIZATION
PERFORMANCE
200 POINTS (CHECKPOINT 1: 100 PTS • CHECKPOINT 2: 100 PTS)
LOGSTREAM 50K (LITE) — ZERO-JANK VIRTUALIZED TERMINAL

Build a high-performance browser log inspector capable of rendering 50,000 initial server logs plus 25 live streaming logs per second smoothly—without ever exceeding 60 log DOM nodes.

Checkpoint 1: 100 PTS — Virtualized List & Hard DOM Cap
Checkpoint 2: 100 PTS — Sticky Auto-Scroll, Filtering & Jump-to-Match
01_GOALS.TXT
Understand why large DOM trees freeze browsers and how windowed virtualization solves it.
Implement scroll-offset math and spacer containers in Vanilla JavaScript.
Build fast live filtering, keyword search, and jump-to-match navigation over large arrays.
Prevent XSS and layout thrashing when rendering streaming data.
02_REQUIREMENTS.TXT

You should create a web application that connects to the provided starter generator.js log stream and lets developers inspect, filter, and search logs without frame drops. The application should have the following features:

CHECKPOINT 1 (100 PTS) — VIRTUALIZED LIST & HARD DOM CAP

Load 50,000 initial logs and stream 25 new logs/second smoothly while strictly guaranteeing document.querySelectorAll('.log-row').length <= 60 at all times, plus a Pause/Resume stream toggle and live stats bar (Total Logs, Filtered Count, Active DOM Nodes).

CHECKPOINT 2 (100 PTS) — STICKY AUTO-SCROLL, FILTERING & JUMP-TO-MATCH

Auto-scroll smoothly when pinned to the bottom, pause auto-scroll immediately when the user scrolls upward (showing a "Jump to Latest" button), filter by log level (INFO, WARN, ERROR, DEBUG), and support keyword search with Next / Previous Match buttons that scroll the virtual viewport directly to the target row.

03_TECHNICAL_DETAILS.MD

For this project, you must use pure Vanilla HTML, CSS, and JavaScript—no React, TanStack Virtual, or external UI libraries. Your virtual scroller should calculate the visible start and end indices from scrollTop and position only the visible slice inside a full-height spacer container.

To compute the visible window slice from scroll position, here is a basic pattern you can adapt:

TERMINAL · JAVASCRIPT
COPY
function getVisibleRange(scrollTop, viewportHeight, rowHeight, totalCount, overscan = 5) {
  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const visibleCount = Math.ceil(viewportHeight / rowHeight) + overscan * 2;
  const end = Math.min(totalCount, start + visibleCount);
  return { start, end, offsetY: start * rowHeight };
}

Use textContent or safe DOM fragment creation to avoid XSS vulnerabilities and unnecessary layout thrashing.

04_TECH_STACK.TXT
HTML5: Semantic terminal dashboard layout and strict .log-row class contract on rendered rows.
CSS3: Monospace typography, fixed row height for predictable scroll math, and will-change: transform.
JavaScript (ES6+): Virtualized scroll math, requestAnimationFrame batching, and Array filtering/indexing.
05_README_QUESTIONS.MD
Include screenshots or a short screen recording of what you built in your repository's README.md, and answer the questions below (referencing your actual functions and code):
QUESTION 01

Show me how you update .log-row elements on scroll. Are you reusing a fixed pool of nodes or re-rendering the visible slice, and how do you guarantee it never goes above 60 nodes even if I zoom out?

QUESTION 02

While 25 new logs are coming in every second, how does your code know the difference between me scrolling up and your own auto-scroll? Also, how does "Next Match" figure out the exact scrollTop when a level filter is turned on?

USER_STORIES.CHK
0/11 DONE
Load 50,000 initial logs and stream 25 new logs per second without freezing the UI thread.
Strictly maintain document.querySelectorAll('.log-row').length <= 60 during load, scrolling, and filtering.
Implement smooth virtual scrolling with accurate scrollbar height and zero row overlap or drift.
Support sticky auto-scroll that pauses immediately when the user scrolls up and displays a "Jump to Latest" button.
Filter logs by severity level (INFO, WARN, ERROR, DEBUG) cleanly against both historical and incoming logs.
Support live keyword search with match count display and highlighted matches.
Implement "Next Match" and "Previous Match" navigation that jumps the virtual viewport directly to the matching log line.
Display live stats (Total Logs, Filtered Count, and Rendered DOM Nodes) plus a Pause/Resume stream button.
(Optional) Add Regex search support (with invalid-regex error handling) or a live Canvas error-rate sparkline.
Ensure zero console errors and clean memory management during extended streaming.
Document your virtualization approach, include screenshots or a short screen recording in the README, and deploy the live site.
```
