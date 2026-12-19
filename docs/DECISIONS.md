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
