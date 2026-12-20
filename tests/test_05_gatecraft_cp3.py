"""Mission 05: GateCraft (Lite), Checkpoint 3 and the core stories: presets, JSON export / import, auto-save, README.

Shares the board helpers of test_05_gatecraft.py; one test per user story in docs/brief/05-gatecraft.md.
"""
import json
import re
from pathlib import Path

from checks import no_horizontal_overflow
from test_05_gatecraft import add, part, press, ready, state, ticks, wait_state, wire

ROOT = Path(__file__).resolve().parent.parent


def load_preset(page, setup, pid):
    btn = page.locator(f'#presets [data-preset="{pid}"]')
    btn.wait_for(timeout=10000)
    press(page, setup, btn)
    page.wait_for_function("() => document.querySelectorAll('.part').length === 6 && document.querySelectorAll('.wire').length === 6")


def by_label(page, label):
    """[type, data-id] of every part whose board label is `label` (a preset labels a gate and its LED alike)."""
    return page.evaluate("""l => [...document.querySelectorAll('.part')].filter(g => g.querySelector('.label')?.textContent === l)
        .map(g => [g.dataset.type, g.dataset.id])""", label)


def test_one_click_preset(open_page, setup):
    """CP3: Include at least 1 one-click demo preset (e.g., Half Adder or SR-Latch) for instant verification."""
    page = ready(open_page)
    add(page, setup, "AND")                                    # a preset replaces whatever is on the board
    load_preset(page, setup, "sr-latch")
    assert page.locator('#presets [data-preset="sr-latch"]').inner_text().strip() == "Load SR latch"
    ids = {label: dict(by_label(page, label)) for label in ("S", "R", "Q", "Q'")}
    s_in, r_in, q_led, nq_led = ids["S"]["INPUT"], ids["R"]["INPUT"], ids["Q"]["LED"], ids["Q'"]["LED"]
    assert "SR latch" in page.locator("#status").inner_text()
    page.wait_for_timeout(300)
    assert state(page, f'.part[data-id="{q_led}"]') == "0"     # it loads settled: Q = 0, Q' = 1, no oscillation
    assert state(page, f'.part[data-id="{ids["Q'"]["LED"]}"]') == "1"
    press(page, setup, part(page, s_in))
    wait_state(page, f'.part[data-id="{q_led}"]', "1")
    press(page, setup, part(page, s_in))
    page.wait_for_function("t => Number(document.querySelector('#count-ticks').textContent) > t + 5", arg=ticks(page))
    assert state(page, f'.part[data-id="{q_led}"]') == "1"     # remembered
    press(page, setup, part(page, r_in))
    wait_state(page, f'.part[data-id="{q_led}"]', "0")
    # second preset: the half adder's truth table
    load_preset(page, setup, "half-adder")
    a, b = dict(by_label(page, "A"))["INPUT"], dict(by_label(page, "B"))["INPUT"]
    sum_led, carry_led = dict(by_label(page, "Sum"))["LED"], dict(by_label(page, "Carry"))["LED"]
    press(page, setup, part(page, a))
    wait_state(page, f'.part[data-id="{sum_led}"]', "1")
    assert state(page, f'.part[data-id="{carry_led}"]') == "0"
    press(page, setup, part(page, b))
    wait_state(page, f'.part[data-id="{carry_led}"]', "1")
    wait_state(page, f'.part[data-id="{sum_led}"]', "0")
    no_horizontal_overflow(page)


CIRCUIT = {"app": "gatecraft", "version": 1, "parts": [
    {"id": "p40", "type": "INPUT", "x": 2, "y": 2, "out": 1, "on": 1, "label": "In"},
    {"id": "p41", "type": "NOT", "x": 10, "y": 2},
    {"id": "p42", "type": "LED", "x": 18, "y": 2}],
    "wires": [{"id": "w43", "from": "p40", "to": "p41", "pin": 0}, {"id": "w44", "from": "p41", "to": "p42", "pin": 0}]}


def import_text(page, name, text):
    page.set_input_files("#import-file", files=[{"name": name, "mimeType": "application/json", "buffer": text.encode()}])


def test_json_export_import_and_autosave(open_page, setup):
    """CP3: Export and import circuits as JSON files, plus auto-save the current workspace to localStorage."""
    page = ready(open_page)
    load_preset(page, setup, "half-adder")
    with page.expect_download() as dl:
        press(page, setup, page.locator("#export"))
    download = dl.value
    assert download.suggested_filename == "gatecraft-circuit.json"
    data = json.loads(open(download.path(), encoding="utf-8").read())
    assert data["app"] == "gatecraft" and data["version"] == 1 and data["grid"] == {"cols": 48, "rows": 30}
    assert len(data["parts"]) == 6 and len(data["wires"]) == 6
    assert {"id", "type", "x", "y", "out", "on"} <= set(data["parts"][0]) and set(data["wires"][0]) == {"id", "from", "to", "pin"}
    # import a different circuit: the board is replaced, ids are kept, and a new part gets an id past the imported ones
    import_text(page, "inverter.json", json.dumps(CIRCUIT))
    page.wait_for_function("() => document.querySelectorAll('.part').length === 3")
    assert "Imported inverter.json" in page.locator("#status").inner_text()
    assert sorted(page.eval_on_selector_all(".part", "els => els.map(e => e.dataset.id)")) == ["p40", "p41", "p42"]
    wait_state(page, '.part[data-id="p42"]', "0")              # NOT(1) reaches the LED
    assert add(page, setup, "OR") == "p45"
    # the exported file imports back to the same board
    import_text(page, "round-trip.json", json.dumps(data))
    page.wait_for_function("() => document.querySelectorAll('.part').length === 6 && document.querySelectorAll('.wire').length === 6")
    # auto-save: the board survives a reload
    press(page, setup, part(page, dict(by_label(page, "A"))["INPUT"]))
    page.wait_for_function("k => (JSON.parse(localStorage.getItem(k) || 'null')?.parts || []).some(p => p.label === 'A' && p.on === 1)",
                           arg="gatecraft.board.v1", timeout=5000)
    assert "Auto-saved" in page.locator("#saved").inner_text()
    page.reload(wait_until="networkidle")
    page.wait_for_selector("html[data-ready]")
    assert page.locator(".part").count() == 6 and page.locator(".wire").count() == 6
    assert "Restored your last board" in page.locator("#status").inner_text()
    assert state(page, f'.part[data-id="{dict(by_label(page, "A"))["INPUT"]}"]') == "1"


def test_zero_console_errors_wiring_and_io(open_page, setup):
    """core: Validate zero console errors across wiring, deletion, and JSON import/export."""
    page = ready(open_page)
    a, g, led = add(page, setup, "INPUT"), add(page, setup, "AND"), add(page, setup, "LED")
    w1 = wire(page, a, g, 0, setup)
    wire(page, a, g, 1, setup)
    wire(page, g, led, 0, setup)
    press(page, setup, page.locator(f'.wire[data-id="{w1}"]'))
    page.wait_for_function("id => !document.querySelector(`.wire[data-id=\"${id}\"]`)", arg=w1)
    press(page, setup, part(page, g))
    press(page, setup, page.locator("#delete"))
    assert page.locator(".wire").count() == 0
    with page.expect_download():
        press(page, setup, page.locator("#export"))
    # broken files are refused with a message, the board stays as it was, and nothing reaches the console
    bad = {
        "not-json.json": "{ nope",
        "other.json": json.dumps({"hello": 1}),
        "future.json": json.dumps({**CIRCUIT, "version": 9}),
        "overlap.json": json.dumps({**CIRCUIT, "parts": CIRCUIT["parts"] + [{"id": "p50", "type": "OR", "x": 3, "y": 3}]}),
        "dangling.json": json.dumps({**CIRCUIT, "wires": [{"id": "w60", "from": "p40", "to": "p99", "pin": 0}]}),
        "unknown.json": json.dumps({**CIRCUIT, "parts": [{"id": "p1", "type": "FLUX", "x": 0, "y": 0}], "wires": []}),
    }
    for name, text in bad.items():
        import_text(page, name, text)
        page.wait_for_function("n => document.querySelector('#status').textContent.startsWith(n)", arg=name)
        assert "was not imported" in page.locator("#status").inner_text() and page.locator(".part").count() == 2, name
    import_text(page, "good.json", json.dumps(CIRCUIT))
    page.wait_for_function("() => document.querySelectorAll('.part').length === 3")


def test_readme_documents_tick_loop_and_schema(open_page, setup):
    """core: Document your tick-based simulation loop and JSON schema, include screenshots or a short screen recording in the README, and deploy the live site."""
    readme = (ROOT / "05-gatecraft/README.md").read_text(encoding="utf-8")
    for needle in ("### The tick loop", "## JSON schema", "stepSimulation", "nextStates", "createLoop", "circuit.remove",
                   "circuit.restore", "seq", '"app": "gatecraft"', "https://aimanmalib.github.io/script-wars-2026/05-gatecraft/"):
        assert needle in readme, needle
    images = re.findall(r"!\[[^\]]+\]\(([^)]+)\)", readme)
    assert len(images) >= 3 and all((ROOT / "05-gatecraft" / src).is_file() for src in images)
    # the schema example in the README is a file the app accepts: import it on the live page
    example = re.search(r"## JSON schema.*?```json\n(.*?)```", readme, re.S).group(1)
    page = ready(open_page)
    import_text(page, "readme-example.json", example)
    page.wait_for_function("() => document.querySelectorAll('.part').length === 2 && document.querySelectorAll('.wire').length === 1")
