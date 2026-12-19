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


RISKY_JS = """const el = document.querySelector('p');
el.innerHTML = '<b>x</b>';
el.outerHTML = '<i></i>';
el.insertAdjacentHTML('beforeend', '<u></u>');
document.write('x');
eval('1 + 1');
const f = new Function('return 1');
console.log('debug');
"""


def test_risky_apis_and_inline_handlers_fail_with_file_and_line(tmp_path):
    page = GOOD.replace("<a href", '<button onclick="go()">Go</button>\n<a href').replace(
        "</body>", "<script>\nconsole.warn('left');\n</script></body>")
    r = run(tmp_path, {"01-x/index.html": page, "01-x/README.md": "# x", "01-x/app.js": RISKY_JS,
                       "shared/dom.js": "export const a = (n) => n.innerHTML;\n",
                       "assets/hub.js": "window.eval('x');\n"})
    assert r.returncode == 1
    for needle in ("01-x/app.js:2: risky API innerHTML", "01-x/app.js:3: risky API outerHTML",
                   "01-x/app.js:4: risky API insertAdjacentHTML", "01-x/app.js:5: risky API document.write",
                   "01-x/app.js:6: risky API eval(", "01-x/app.js:7: risky API new Function(",
                   "01-x/app.js:8: risky API leftover console.", "shared/dom.js:1: risky API innerHTML",
                   "01-x/index.html:3: inline event handler <button onclick=>",
                   "01-x/index.html:5: risky API leftover console."):
        assert needle in r.stdout, (needle, r.stdout)
    assert "assets/hub.js:1: risky API eval(" in r.stdout  # window.eval is still eval


def test_safe_lookalikes_pass(tmp_path):
    js = "el.textContent = 'innerText';\nconst retrieval = 1;\nmy.evaluate(2);\nbtn.addEventListener('click', go);\n"
    page = GOOD.replace("<a href", '<a data-onclick="x" href')
    r = run(tmp_path, {"01-x/index.html": page, "01-x/README.md": "# x", "01-x/app.js": js})
    assert r.returncode == 0, r.stdout
