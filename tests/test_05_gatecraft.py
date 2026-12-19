"""Mission 05: GateCraft (Lite). One test per user story in docs/brief/05-gatecraft.md."""
import pytest

from checks import no_horizontal_overflow, tap_targets

URL = "05-gatecraft/"
CELL = 20
TYPES = ["AND", "OR", "XOR", "NOT", "INPUT", "LED"]
pending = pytest.mark.skip(reason="pending: later checkpoint")


def ready(open_page):
    pg = open_page(URL)
    pg.wait_for_selector("html[data-ready]", timeout=20000)
    return pg


def press(page, setup, locator):
    """A finger tap on the phone setup, a mouse click elsewhere."""
    locator.tap() if setup.startswith("webkit") else locator.click()


def add(page, setup, kind):
    before = page.locator(".part").count()
    press(page, setup, page.locator(f'.bin-part[data-type="{kind}"]'))
    page.wait_for_function("n => document.querySelectorAll('.part').length === n", arg=before + 1)
    return page.locator(".part").nth(before).get_attribute("data-id")


def part(page, pid):
    return page.locator(f'.part[data-id="{pid}"]')


def pin(page, pid, which):
    return page.locator(f'.part[data-id="{pid}"] .pin[data-pin="{which}"]')


def wire(page, src, dst, which, setup):
    n = page.locator(".wire").count()
    press(page, setup, pin(page, src, "out"))
    press(page, setup, pin(page, dst, which))
    page.wait_for_function("n => document.querySelectorAll('.wire').length === n", arg=n + 1)
    return page.locator(f'.wire[data-from="{src}"][data-to="{dst}"]').last.get_attribute("data-id")


def cell(page, pid):
    return page.evaluate(r"""id => { const m = document.querySelector(`.part[data-id="${id}"]`).getAttribute('transform')
        .match(/translate\(([-\d.]+) ([-\d.]+)\)/); return [Number(m[1]) / 20, Number(m[2]) / 20]; }""", pid)


def drag(page, pid, dx, dy):
    """Pointer events straight into the page, the same on mouse and touch setups."""
    part(page, pid).scroll_into_view_if_needed()
    page.evaluate("""([id, dx, dy]) => {
        const box = document.querySelector(`.part[data-id="${id}"] .hitbox`); const r = box.getBoundingClientRect();
        const x = r.left + 10, y = r.top + r.height / 2;
        const fire = (t, el, px, py) => el.dispatchEvent(new PointerEvent(t, { clientX: px, clientY: py, pointerId: 3, bubbles: true, isPrimary: true, button: 0 }));
        fire('pointerdown', box, x, y);
        for (let i = 1; i <= 6; i++) fire('pointermove', document, x + dx * i / 6, y + dy * i / 6);
        fire('pointerup', document, x + dx, y + dy); }""", [pid, dx, dy])


def state(page, sel):
    return page.locator(sel).get_attribute("data-state")


def wait_state(page, sel, value):
    page.wait_for_function("([s, v]) => document.querySelector(s)?.getAttribute('data-state') === v", arg=[sel, value], timeout=5000)


def test_fixed_grid_workspace_renders(open_page, setup):
    """CP1: Render a clean fixed-grid circuit workspace using pure DOM/SVG or HTML5 Canvas (no external libraries)."""
    page = ready(open_page)
    board = page.locator("svg#board")
    assert board.get_attribute("width") == "960" and board.get_attribute("height") == "600"
    assert board.get_attribute("viewBox") == "0 0 960 600"
    assert page.locator("svg#board pattern#grid-dots").count() == 1
    assert page.locator("svg#board rect.grid").first.get_attribute("fill") == "url(#grid-dots)"
    # The rendered board keeps its fixed size at every viewport; small screens scroll the bench instead of shrinking it.
    assert board.bounding_box()["width"] == pytest.approx(960, abs=1)
    srcs = page.evaluate("[...document.scripts].map(s => s.src).filter(Boolean)")
    assert srcs and all(s.startswith(page.url.split("05-gatecraft/")[0]) for s in srcs), srcs
    assert page.locator(".bin-part").count() == len(TYPES)
    assert page.locator("#empty").is_visible()
    no_horizontal_overflow(page)
    tap_targets(page)


def test_place_drag_delete_components(open_page, setup):
    """CP1: Support placing, dragging, and deleting AND, OR, NOT, XOR, Toggle Input, and LED Output components."""
    page = ready(open_page)
    ids = {kind: add(page, setup, kind) for kind in TYPES}
    assert sorted(page.eval_on_selector_all(".part", "ps => ps.map(p => p.dataset.type)")) == sorted(TYPES)
    cells = [tuple(cell(page, i)) for i in ids.values()]
    assert len(set(cells)) == len(cells), "parts overlap"
    assert page.locator("#empty").is_hidden()
    # drag the NOT gate three cells right and four down (an empty spot): it snaps to the grid
    x, y = cell(page, ids["NOT"])
    scale = page.evaluate("document.querySelector('#board').getScreenCTM().a")
    drag(page, ids["NOT"], 3 * CELL * scale + 4, 4 * CELL * scale + 3)
    assert cell(page, ids["NOT"]) == [x + 3, y + 4]
    assert f"column {int(x) + 4}, row {int(y) + 5}" in part(page, ids["NOT"]).get_attribute("aria-label")
    # keyboard: arrow keys move the focused part one cell
    part(page, ids["LED"]).focus()
    lx, ly = cell(page, ids["LED"])
    page.keyboard.press("ArrowDown")
    assert cell(page, ids["LED"]) == [lx, ly + 1]
    # delete with the toolbar button, then with the Delete key
    press(page, setup, page.locator("#delete"))
    assert part(page, ids["LED"]).count() == 0
    part(page, ids["XOR"]).focus()
    page.keyboard.press("Delete")
    assert part(page, ids["XOR"]).count() == 0
    assert page.locator(".part").count() == 4
    assert page.locator("#delete").is_disabled()
    no_horizontal_overflow(page)


def test_wire_output_to_input_and_delete_wire(open_page, setup):
    """CP1: Allow users to connect an output pin to an input pin with a visible wire and delete individual wires on click."""
    page = ready(open_page)
    sw, gate, led = add(page, setup, "INPUT"), add(page, setup, "AND"), add(page, setup, "LED")
    w = wire(page, sw, gate, 1, setup)
    line = page.locator(f'.wire[data-id="{w}"] .wire-line')
    assert line.get_attribute("d").startswith("M") and line.is_visible()
    assert page.locator("#count-wires").inner_text() == "1"
    # input first, then output, also connects
    press(page, setup, pin(page, led, 0))
    press(page, setup, pin(page, gate, "out"))
    page.wait_for_function("document.querySelectorAll('.wire').length === 2")
    # Escape cancels a wire in progress
    press(page, setup, pin(page, sw, "out"))
    page.keyboard.press("Escape")
    assert page.locator(".pending").get_attribute("d") == ""
    # clicking a wire deletes that wire only
    press(page, setup, page.locator(f'.wire[data-id="{w}"]'))
    page.wait_for_function("document.querySelectorAll('.wire').length === 1")
    assert page.locator(f'.wire[data-id="{w}"]').count() == 0
    assert "Deleted the wire" in page.locator("#status").inner_text()
    # keyboard wiring: W on the source, Enter on the target picks its first free input
    part(page, sw).focus()
    page.keyboard.press("w")
    part(page, gate).focus()
    page.keyboard.press("Enter")
    page.wait_for_function("document.querySelectorAll('.wire').length === 2")
    assert page.locator(f'.wire[data-from="{sw}"][data-to="{gate}"]').count() == 1
    no_horizontal_overflow(page)


def test_high_low_states_visible(open_page, setup):
    """CP1: Visually distinguish HIGH (1) and LOW (0) signal states on wires, pins, and LEDs in real time."""
    page = ready(open_page)
    sw, led, inv, led2 = add(page, setup, "INPUT"), add(page, setup, "LED"), add(page, setup, "NOT"), add(page, setup, "LED")
    w = wire(page, sw, led, 0, setup)
    wire(page, inv, led2, 0, setup)
    wait_state(page, f'.part[data-id="{led2}"]', "1")      # NOT with nothing on its input outputs 1
    assert state(page, f'.part[data-id="{led}"]') == "0"
    lo = page.locator(f'.wire[data-id="{w}"] .wire-line').evaluate("e => { const s = getComputedStyle(e); return [s.stroke, s.strokeDasharray]; }")
    press(page, setup, part(page, sw))
    wait_state(page, f'.part[data-id="{led}"]', "1")
    wait_state(page, f'.wire[data-id="{w}"]', "1")
    assert state(page, f'.part[data-id="{led}"] .pin[data-pin="0"]') == "1"
    assert state(page, f'.part[data-id="{sw}"] .pin[data-pin="out"]') == "1"
    hi = page.locator(f'.wire[data-id="{w}"] .wire-line').evaluate("e => { const s = getComputedStyle(e); return [s.stroke, s.strokeDasharray]; }")
    assert hi[0] != lo[0] and hi[1] != lo[1], (lo, hi)   # colour AND dash pattern change, so state is not colour-only
    assert part(page, led).locator(".value").text_content() == "1"
    assert "high" in part(page, led).get_attribute("aria-label")
    press(page, setup, part(page, sw))
    wait_state(page, f'.part[data-id="{led}"]', "0")
    assert part(page, led).locator(".value").text_content() == "0"


def test_deleting_gate_removes_its_wires(open_page, setup):
    """CP1: Cleanly delete all attached wires whenever a gate is removed from the board."""
    page = ready(open_page)
    a, b, gate, led = add(page, setup, "INPUT"), add(page, setup, "INPUT"), add(page, setup, "AND"), add(page, setup, "LED")
    wire(page, a, gate, 0, setup)
    wire(page, b, gate, 1, setup)
    wire(page, gate, led, 0, setup)
    # a second driver on the LED input replaces the first: one wire per input pin
    press(page, setup, pin(page, a, "out"))
    press(page, setup, pin(page, led, 0))
    page.wait_for_function("([to, f]) => [...document.querySelectorAll('.wire')].some(w => w.dataset.to === to && w.dataset.from === f)", arg=[led, a])
    assert page.locator(".wire").count() == 3
    press(page, setup, pin(page, gate, "out"))
    press(page, setup, pin(page, led, 0))
    page.wait_for_function("([to, f]) => [...document.querySelectorAll('.wire')].some(w => w.dataset.to === to && w.dataset.from === f)", arg=[led, gate])
    part(page, gate).focus()
    page.keyboard.press("Delete")
    page.wait_for_function("document.querySelectorAll('.part').length === 3")
    assert page.locator(".wire").count() == 0
    assert page.locator("#board").get_attribute("data-wires") == "0"
    assert page.locator(f'.wire[data-from="{gate}"], .wire[data-to="{gate}"]').count() == 0
    assert "3 wires" in page.locator("#status").inner_text()
    # the board keeps working: no dangling reference breaks the next tick or the next wire
    wire(page, a, led, 0, setup)
    press(page, setup, part(page, a))
    wait_state(page, f'.part[data-id="{led}"]', "1")


@pending
def test_tick_loop_play_pause_step_speed(open_page, setup):
    """CP2: Execute a double-buffered tick simulation loop with Play, Pause, Single-Step, and adjustable tick speed."""
    raise NotImplementedError


@pending
def test_sr_latch_feedback_without_overflow(open_page, setup):
    """CP2: Successfully build and simulate a feedback circuit (e.g., an SR-Latch) without stack overflow or freezing."""
    raise NotImplementedError


@pending
def test_one_click_preset(open_page, setup):
    """CP3: Include at least 1 one-click demo preset (e.g., Half Adder or SR-Latch) for instant verification."""
    raise NotImplementedError


@pending
def test_json_export_import_and_autosave(open_page, setup):
    """CP3: Export and import circuits as JSON files, plus auto-save the current workspace to localStorage."""
    raise NotImplementedError


@pending
def test_optional_clock_undo_or_timing_diagram(open_page, setup):
    """optional: (Optional) Add a Clock Pulse component, Undo/Redo, or a live square-wave Timing Diagram."""
    raise NotImplementedError


@pending
def test_zero_console_errors_wiring_and_io(open_page, setup):
    """core: Validate zero console errors across wiring, deletion, and JSON import/export."""
    raise NotImplementedError


@pending
def test_readme_documents_tick_loop_and_schema(open_page, setup):
    """core: Document your tick-based simulation loop and JSON schema, include screenshots or a short screen recording in the README, and deploy the live site."""
    raise NotImplementedError
