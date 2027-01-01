<p align="center"><img src="assets/logo.svg" alt="Script Wars 2026 hub mark" width="72" height="72"></p>

<h1 align="center">Script Wars 2026: five vanilla missions</h1>

<p align="center"><b>Five frontend missions in plain HTML, CSS and JavaScript, each acceptance criterion backed by a browser test that runs in 4 setups: Chromium at 3 widths and WebKit on an iPhone 13 profile.</b></p>

<p align="center"><img src="assets/zero-deps-badge.svg" alt="dependencies: zero, vanilla" width="178" height="20"></p>

<p align="center"><a href="https://aimanmalib.github.io/script-wars-2026/">Live hub</a> · <a href="docs/test-report.md">Test report</a> · <a href="docs/DECISIONS.md">Design decisions</a></p>

<p align="center"><img src="assets/shots/hub-light.jpg" alt="The hub page in light mode: title, points board and mission list" width="49%"> <img src="assets/shots/hub-dark.jpg" alt="The hub page in dark mode" width="49%"></p>

Solutions for **Script Wars 2026**: five frontend missions built in the 24-hour window with plain HTML, CSS and JavaScript, no dependencies.
The event is run by GeekHaven and OpenCode at IIIT Allahabad. There are two Easy missions, two Moderate and one
Difficult. The live hub is published on GitHub Pages when the repository opens.

## For judges: what to check in two minutes

1. Open the live hub. Every mission has a row with its tier, points, a one-line summary, a **Live demo** button and a
   **Code** button that opens its folder.
2. Open a mission folder. Its `README.md` has a table that lists every acceptance criterion and checkpoint from the
   brief, marks it done, and names the test that proves it.
3. Open the browser console on any page. It should stay empty: no errors, no warnings, no failed requests. The test
   suite fails on any of those, so a clean console is checked on every run rather than hoped for.
4. Open [docs/test-report.md](docs/test-report.md) for the latest pass and fail counts in each browser setup.

## Missions

The missions were published at kickoff (20 December 2026, 00:00 IST). Each one lives in its own folder with an
`index.html`, `styles.css`, `app.js`, small ES modules in `js/` and a `README.md` that maps every acceptance criterion
and checkpoint to the test that proves it.

| Mission | Tier | Points | Live demo | Folder | Stories passing |
|---|---|---|---|---|---|
| CadenceLock (Lite) | Easy | 100 | [Open](https://aimanmalib.github.io/script-wars-2026/01-cadence-lock/) | [`01-cadence-lock/`](01-cadence-lock/) | 12 / 12 |
| PixelReplay | Easy | 100 | [Open](https://aimanmalib.github.io/script-wars-2026/02-pixel-replay/) | [`02-pixel-replay/`](02-pixel-replay/) | 11 / 11 |
| PortalTab (2-Window Edition) | Moderate | 200 | [Open](https://aimanmalib.github.io/script-wars-2026/03-portal-tab/) | [`03-portal-tab/`](03-portal-tab/) | 11 / 11 |
| LogStream 50K (Lite) | Moderate | 200 | [Open](https://aimanmalib.github.io/script-wars-2026/04-logstream-50k/) | [`04-logstream-50k/`](04-logstream-50k/) | 11 / 11 |
| GateCraft (Lite) | Difficult | 400 | [Open](https://aimanmalib.github.io/script-wars-2026/05-gatecraft/) | [`05-gatecraft/`](05-gatecraft/) | 12 / 12 |

All checkpoints and every user story of all five missions are built, optional stories included: 1,000 of 1,000
points. GateCraft's optional story asks for one of a clock, undo and redo, or a timing diagram; it has all three.

## Timeline

Before kickoff this repository held the hub page, the shared styles, a sample page and the test runner (`tools/`, `tests/`, `shared/`). No mission code existed then. Each mission folder was created after kickoff, and the commit history shows when.

## Run it locally

```bash
python3 -m http.server 8000
# open http://localhost:8000/
```

Any static file server works. Every page uses relative paths, so the same files run unchanged under the GitHub
Pages path `/script-wars-2026/`.

Open the pages through a local server (python3 -m http.server 8000). Opened straight from disk, each page shows a short notice instead of the app, because browsers do not load ES modules from file://.

## Testing

Development only: none of this ships to the browser. Needs Python 3 with `pytest` and Playwright (Chromium + WebKit).

```bash
python3 tools/semak_vanilla.py   # static check: no external scripts, styles or imports; page meta; unique ids
python3 tools/uji.py --semua     # every browser test; rewrites docs/test-report.md
python3 tools/uji.py --misi 03   # one mission's tests
```

`tools/uji.py` serves the repository under `/script-wars-2026/` (the Pages path) and runs each test in Chromium at
1280×800, 768×1024 and 360×740 and in WebKit with the iPhone 13 profile. A console error or warning, an uncaught
exception, a failed request or any HTTP status of 400 or more fails the test. The latest numbers are in
[docs/test-report.md](docs/test-report.md).

## Constraints kept

- Pure vanilla HTML, CSS and JavaScript; native ES modules; no package manager, CDN, web font or icon set.
- System font stack; every icon is inline SVG kept in this repository, with no icon set.
- Responsive from 360 px, keyboard reachable, visible focus, colour contrast of at least 4.5:1, `prefers-reduced-motion`
  respected.
- User input is rendered with `textContent`, never parsed as HTML. `localStorage` is used only where a brief asks for
  persistence.

## How each mission is built

The order never changes. The brief is saved with its source URL and the time it was read. Each acceptance criterion,
checkpoint and optional story becomes a row in a table and a named test, before any feature code exists. The feature
is then written until its test passes in all four browser setups, and the work is committed with a message that names
the checkpoint, so the history reads as a checkpoint log. Interface text sits in one `STRINGS` object at the top of
each module, colours and spacing come from `shared/tokens.css`, and no file grows past 300 lines. When a brief can be
read two ways, the build supports both readings where it can, otherwise the most literal one, and the choice is
written under "Assumptions" in that mission's README.

## Limitations

- Mission folders appear only after kickoff; until then the hub shows each tier as waiting for its brief.
- Tests run on desktop engines with device profiles. They emulate an iPhone 13 screen and touch input but are not a
  physical phone.
- Screen readers are checked through roles, labels and live regions in the tests, not by a person listening with one.
- Nothing is stored on a server. Where a brief asks for saved data it lives in the browser's `localStorage`, so it
  stays on one device and is cleared with the browser's site data.

## Repository layout

```text
index.html, assets/      hub page, favicon, mission data
shared/                  design tokens, base styles, DOM helpers (under 150 lines in total)
0N-<slug>/               one folder per mission
tools/                   test runner, static checker, toolkit sample page
tests/                   browser tests (one file per mission)
docs/                    test report and design decisions
```

Design decisions are recorded in [docs/DECISIONS.md](docs/DECISIONS.md).

## Licence

[MIT](LICENSE)

## Work with Sasa Teguh

[![Work with Sasa Teguh: book a call](https://raw.githubusercontent.com/sasateguh/.github/main/assets/work-with-sasa-teguh.png)](https://sasateguh.com/book)

I built this project. I run [Sasa Teguh](https://sasateguh.com), a studio in Malaysia that builds websites found on Google and in AI answers, and sets up systems like this one for businesses.

[Book a call](https://sasateguh.com/book) · hello@sasateguh.com · [More from Sasa Teguh](https://github.com/sasateguh)
