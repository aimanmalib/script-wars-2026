# Test report

Written by `python3 tools/uji.py --semua`; do not edit by hand. Every test runs in each browser setup below
against a local server that mirrors the GitHub Pages path. A console error or warning, an uncaught exception,
a failed request or an HTTP status of 400 or more fails the test.

- Checks passed: **311**
- Checks failed: **0**
- Skipped (mission not built yet): **0**
- Skipped for any other reason: **0**
- Console errors, warnings and failed requests: **0**
- Browser setups: Chromium 1280×800, Chromium 768×1024, Chromium 360×740, WebKit iPhone 13

| Test file | Chromium 1280×800 | Chromium 768×1024 | Chromium 360×740 | WebKit iPhone 13 |
|---|---|---|---|---|
| `tests/test_00_contoh.py` | 2 passed | 2 passed | 2 passed | 2 passed |
| `tests/test_01_cadence_lock.py` | 12 passed | 12 passed | 12 passed | 12 passed |
| `tests/test_02_pixel_replay.py` | 11 passed | 11 passed | 11 passed | 11 passed |
| `tests/test_02_pixel_replay_history.py` | 1 passed | 1 passed | 1 passed | 1 passed |
| `tests/test_03_portal_tab.py` | 11 passed | 11 passed | 11 passed | 11 passed |
| `tests/test_04_logstream_50k.py` | 12 passed | 12 passed | 12 passed | 12 passed |
| `tests/test_05_gatecraft.py` | 7 passed | 7 passed | 7 passed | 7 passed |
| `tests/test_05_gatecraft_cp3.py` | 4 passed | 4 passed | 4 passed | 4 passed |
| `tests/test_05_gatecraft_history.py` | 5 passed | 5 passed | 5 passed | 5 passed |
| `tests/test_file_protocol.py` | 14 passed | not run | not run | 14 passed |
| `tests/test_hub.py` | 4 passed | 4 passed | 4 passed | 4 passed |
| `tests/test_semak_vanilla.py` | 5 passed, 0 failed (static, no browser) | | | |

"not run" means the file does not collect tests for that setup (the file:// checks run once per engine).
