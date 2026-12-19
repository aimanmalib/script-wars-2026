# Decisions

Product and engineering decisions for this repository, newest last. A later decision that replaces an earlier one says
so with a `Replaces:` line; earlier entries are not edited.

## D1 — No app template or framework scaffold: every file is source that ships as it is

Event rules require pure vanilla HTML/CSS/JS with no build step and no external UI libraries, so nothing here comes
from an app template, starter kit or framework scaffold. Every file is written for this repository.

## D2 — One repository, one folder per mission

Five folders (`01-<slug>/` … `05-<slug>/`) plus a hub page at the root. Each submission links to its own folder, and
the hub gives the judges one place to reach every live demo and every folder.

## D3 — A small shared layer, mission logic stays in its folder

`shared/` holds design tokens, a reset with accessible defaults and a few DOM helpers (under 150 lines in total),
loaded by relative path. Everything a mission does lives in its own folder so each one reads on its own.

## D4 — Tests run in the browsers judges use

Python Playwright drives Chromium at 1280, 768 and 360 px and WebKit with an iPhone 13 profile. Console errors and
warnings, uncaught exceptions, failed requests and HTTP errors fail a test, because error-free execution is judged.
The site is served under the GitHub Pages sub-path during tests so relative paths are proven before publishing.

## D5 — Text and look live in data, not scattered through code

Each mission keeps its interface text in one `STRINGS` object at the top of its module, and colours, spacing and
timing come from `shared/tokens.css`. The hub reads mission data from `assets/missions.json` and test numbers from
`docs/test-report.json`, so neither is typed by hand into the page.

## D6 — The hub's points board

The hub draws 1,000 cells, one per available point, grouped by mission (100, 100, 200, 200, 400). Cells light up as
checkpoints pass. It gives the page its own identity from the event's real scoring instead of decoration, and it is
drawn on a canvas with a single load-time reveal that is skipped under `prefers-reduced-motion`.

## D7 — System fonts

Web fonts would be an external dependency, so text uses the platform's system font stack.

## D8 — Mission folders follow the event's task URLs

Folders are `01-cadence-lock`, `02-pixel-replay`, `03-portal-tab`, `04-logstream-50k` and `05-gatecraft`: the order and
slugs of the event's task pages, so a judge can match each folder to its brief at a glance. Each brief is copied verbatim
into `docs/brief/` with its source URL and fetch time, and every user story maps to one named test.

## D9 — LogStream log source

The LogStream brief says to connect to a "provided starter generator.js", but the published task page links no such
file. Until the organisers publish one, the mission ships its own generator module with the same job (50,000 initial
logs, then 25 per second, levels INFO, WARN, ERROR and DEBUG) behind a small interface, so a provided file can replace
it without touching the viewer.

## D10 — Build order follows points per hour

All five missions get built, but if time runs short the order decides what is left out, so missions are built in order
of expected points per hour, estimated from each brief's user stories and checkpoints:

| Mission | Points | Estimated hours | Points per hour |
|---|---|---|---|
| 04 LogStream 50K | 200 | 2.25 | 89 |
| 03 PortalTab | 200 | 2.5 | 80 |
| 05 GateCraft | 400 | 5 | 80 |
| 01 CadenceLock | 100 | 1.5 | 67 |
| 02 PixelReplay | 100 | 1.5 | 67 |

GateCraft ties PortalTab on the estimate but carries the most risk of running over, so it follows PortalTab.
Within GateCraft, checkpoints are built in order (CP1, CP2, CP3), each committed on its own.

## D11 — PortalTab: test positions, one ball, and an exactly-once handoff

Test browsers cannot place two windows side by side, so `?at=x,y` pins a window's screen position; it also lets a
single-screen device try the handoff in two tabs. Normally one ball exists across all windows: a window that hears of
a ball elsewhere does not spawn one, Reset clears every window, and a closing window hands its ball to a peer. A
handoff carries an `id:hop` key; the sender drops the ball in the crossing frame and the receiver ignores keys it has
seen, so a ball is never doubled, and an unconfirmed handoff returns to the sender as a bounce, so it is never lost.
