#!/usr/bin/env python3
"""Run the browser acceptance tests (development only — not shipped).

    python3 tools/uji.py --semua        # every test file; also rewrites docs/test-report.md + docs/test-report.json
    python3 tools/uji.py --misi 03      # tests/test_03_*.py only (use 00 for the toolkit sample, hub for the hub page)

Each test runs in Chromium 1280x800, 768x1024, 360x740 and WebKit iPhone 13 against a local server that serves the
repository under /script-wars-2026/ (the GitHub Pages path). tests/test_file_protocol.py also opens every
index.html from disk (file://) in Chromium and WebKit: the page must show its notice with zero console problems.
Needs Python Playwright + pytest already installed.
Exit code is pytest's: non-zero when anything fails. The pytest summary line is printed unchanged.
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TESTS = ROOT / "tests"
SETUPS = ["chromium-1280", "chromium-768", "chromium-360", "webkit-iphone13"]
SETUP_LABEL = {"chromium-1280": "Chromium 1280×800", "chromium-768": "Chromium 768×1024",
               "chromium-360": "Chromium 360×740", "webkit-iphone13": "WebKit iPhone 13"}


def pick_files(misi: str | None) -> list[Path]:
    if misi is None:
        return sorted(TESTS.glob("test_*.py"))
    found = sorted(TESTS.glob(f"test_{misi}_*.py")) + sorted(TESTS.glob(f"test_{misi}.py"))
    if not found:
        sys.exit(f"uji.py: no test file matches tests/test_{misi}_*.py")
    return found


def summarise(results: list[dict]) -> dict:
    per_file: dict[str, Counter] = defaultdict(Counter)
    per_cell: dict[tuple[str, str], Counter] = defaultdict(Counter)
    totals, console = Counter(), 0
    for r in results:
        if r["when"] == "teardown" and r["outcome"] == "failed":
            f = r["nodeid"].split("::")[0]
            totals["failed"] += 1  # console / network problem found after the test body passed
            per_file[f]["failed"] += 1
            per_cell[(f, r["setup"] or "-")]["failed"] += 1
            console += r.get("console_problems", 0) or 0  # counted at teardown, after the body ran
            continue
        f = r["nodeid"].split("::")[0]
        per_file[f][r["outcome"]] += 1
        per_cell[(f, r["setup"] or "-")][r["outcome"]] += 1
        totals[r["outcome"]] += 1
    pending = sum(1 for r in results if r["outcome"] == "skipped" and "pending" in r.get("skip_reason", ""))
    return {"passed": totals["passed"], "failed": totals["failed"], "skipped": totals["skipped"], "pending": pending,
            "skipped_other": totals["skipped"] - pending,
            "configs": len(SETUPS), "setups": [SETUP_LABEL[s] for s in SETUPS], "console_errors": console,
            "files": {f: dict(c) for f, c in sorted(per_file.items())},
            "cells": {f"{f}|{s}": dict(c) for (f, s), c in sorted(per_cell.items())}}


def write_report(summary: dict) -> None:
    lines = [
        "# Test report",
        "",
        "Written by `python3 tools/uji.py --semua`; do not edit by hand. Every test runs in each browser setup below",
        "against a local server that mirrors the GitHub Pages path. A console error or warning, an uncaught exception,",
        "a failed request or an HTTP status of 400 or more fails the test.",
        "",
        f"- Checks passed: **{summary['passed']}**",
        f"- Checks failed: **{summary['failed']}**",
        f"- Skipped (mission not built yet): **{summary['pending']}**",
        f"- Skipped for any other reason: **{summary['skipped_other']}**",
        f"- Console errors, warnings and failed requests: **{summary['console_errors']}**",
        f"- Browser setups: {', '.join(summary['setups'])}",
        "",
        "| Test file | " + " | ".join(SETUP_LABEL[s] for s in SETUPS) + " |",
        "|---|" + "---|" * len(SETUPS),
    ]
    for f in summary["files"]:
        if not any(f"{f}|{s}" in summary["cells"] for s in SETUPS):
            c = summary["files"][f]
            lines.append(f"| `{f}` | {c.get('passed', 0)} passed, {c.get('failed', 0)} failed (static, no browser) |"
                         + " |" * (len(SETUPS) - 1))
            continue
        cells = []
        for s in SETUPS:
            c = summary["cells"].get(f"{f}|{s}")
            if c is None:
                cells.append("not run")
                continue
            txt = f"{c.get('passed', 0)} passed"
            if c.get("failed"):
                txt += f", {c['failed']} failed"
            if c.get("skipped"):
                txt += f", {c['skipped']} skipped"
            cells.append(txt)
        lines.append(f"| `{f}` | " + " | ".join(cells) + " |")
    lines += ["", "\"not run\" means the file does not collect tests for that setup (the file:// checks run once per engine)."]
    (ROOT / "docs").mkdir(exist_ok=True)
    (ROOT / "docs/test-report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    (ROOT / "docs/test-report.json").write_text(json.dumps(summary, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--semua", action="store_true", help="run every test file and rewrite the report")
    g.add_argument("--misi", metavar="NN", help="run one mission's tests (01–05, 00 = toolkit sample, hub = hub page)")
    a = ap.parse_args()
    files = pick_files(None if a.semua else a.misi)
    with tempfile.TemporaryDirectory(prefix="sw26-") as tmp:
        out = Path(tmp) / "results.json"
        env = {**os.environ, "SW_RESULTS": str(out), "PYTHONDONTWRITEBYTECODE": "1"}
        cmd = [sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", "--rootdir", str(ROOT),
               *[str(f.relative_to(ROOT)) for f in files]]
        rc = subprocess.run(cmd, cwd=ROOT, env=env).returncode
        results = json.loads(out.read_text(encoding="utf-8")) if out.exists() else []
    summary = summarise(results)
    if a.semua and results:
        write_report(summary)
    print(f"uji.py: {summary['passed']} passed, {summary['failed']} failed, {summary['skipped']} skipped, "
          f"console problems {summary['console_errors']} ({len(files)} file(s) × {len(SETUPS)} setups)")
    return rc


if __name__ == "__main__":
    sys.exit(main())
