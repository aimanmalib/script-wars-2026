"""tools/semak_vanilla.py catches what it promises to catch (no browser needed)."""
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOL = ROOT / "tools/semak_vanilla.py"
GOOD = """<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width">
<title>T</title><link rel="icon" href="../assets/favicon.svg"></head><body>
<a href="https://example.org/">link</a><script type="module" src="app.js"></script></body></html>"""


def run(tmp: Path, files: dict) -> subprocess.CompletedProcess:
    (tmp / "tools").mkdir(exist_ok=True)
    shutil.copy(TOOL, tmp / "tools/semak_vanilla.py")
    for rel, text in files.items():
        (tmp / rel).parent.mkdir(parents=True, exist_ok=True)
        (tmp / rel).write_text(text, encoding="utf-8")
    return subprocess.run([sys.executable, "-I", str(tmp / "tools/semak_vanilla.py")], capture_output=True, text=True)


def test_clean_page_passes(tmp_path):
    r = run(tmp_path, {"01-x/index.html": GOOD, "01-x/README.md": "# x", "01-x/app.js": 'import { a } from "./a.js";'})
    assert r.returncode == 0, r.stdout


def test_cdn_script_bare_import_and_css_url_fail(tmp_path):
    r = run(tmp_path, {
        "01-x/index.html": GOOD.replace('src="app.js"', 'src="https://cdn.example/lib.js"'),
        "01-x/README.md": "# x",
        "01-x/app.js": 'import confetti from "canvas-confetti";',
        "01-x/styles.css": '@import url("https://fonts.example/css"); a { background: url(/img.png); }',
    })
    assert r.returncode == 1
    for needle in ("cdn.example", "canvas-confetti", "fonts.example", "/img.png"):
        assert needle in r.stdout


def test_page_meta_ids_readme_and_npm_fail(tmp_path):
    bare = "<html><head></head><body><p id='a'></p><p id='a'></p></body></html>"
    r = run(tmp_path, {"02-y/index.html": bare, "package.json": "{}"})
    assert r.returncode == 1
    for needle in ("doctype", "<html lang>", "meta viewport", 'rel="icon"', "<title>", "duplicate id", "README.md", "npm"):
        assert needle in r.stdout, needle
