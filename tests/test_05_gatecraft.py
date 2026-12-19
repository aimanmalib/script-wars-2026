"""Mission 05: GateCraft (Lite). One test per user story in docs/brief/05-gatecraft.md."""
import pytest

from checks import no_horizontal_overflow, tap_targets

URL = "05-gatecraft/"
CELL = 20
TYPES = ["AND", "OR", "XOR", "NOT", "INPUT", "LED"]   # the six parts CP1 names
EXTRA = ["NAND", "NOR"]                              # CP2: the two-gate SR latch of the brief needs NOR (or NAND)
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
    assert page.locator(".bin-part").count() == len(TYPES + EXTRA)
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


def ticks(page):
    return int(page.locator("#count-ticks").text_content())


def node_states(page, ids):
    """Every part's output in ONE read, so no tick lands between two of them."""
    return page.evaluate("ids => ids.map(id => document.querySelector(`.part[data-id=\"${id}\"]`).getAttribute('data-state'))", ids)


def test_tick_loop_play_pause_step_speed(open_page, setup):
    """CP2: Execute a double-buffered tick simulation loop with Play, Pause, Single-Step, and adjustable tick speed."""
    page = ready(open_page)
    play, step, speed = page.locator("#play"), page.locator("#step"), page.locator("#speed")
    assert play.get_attribute("data-state") == "playing" and play.inner_text().strip() == "Pause"
    page.wait_for_function("document.querySelector('#count-ticks').textContent > 3", timeout=10000)   # it runs on load
    # A NOT gate feeding its own input: the smallest feedback loop. It must flip once per tick, never recurse.
    inv = add(page, setup, "NOT")
    wire(page, inv, inv, 0, setup)
    press(page, setup, play)
    assert play.get_attribute("data-state") == "paused" and play.inner_text().strip() == "Play"
    t0 = ticks(page)
    page.wait_for_timeout(400)
    assert ticks(page) == t0, "paused loop still ticks"
    s0 = state(page, f'.part[data-id="{inv}"]')
    press(page, setup, step)
    assert ticks(page) == t0 + 1
    s1 = state(page, f'.part[data-id="{inv}"]')
    assert s1 != s0 and state(page, f'.wire[data-from="{inv}"]') == s1
    page.keyboard.press("s")                                  # page-wide shortcut, same as the button
    assert ticks(page) == t0 + 2 and state(page, f'.part[data-id="{inv}"]') == s0
    assert "Tick " in page.locator("#status").inner_text()
    # slowest stop on the slider: about one tick a second
    speed.focus()
    page.keyboard.press("Home")
    assert page.locator("#speed-out").text_content() == "1 tick/s"
    assert speed.get_attribute("aria-valuetext") == "1 tick per second"
    page.keyboard.press("p")
    assert play.get_attribute("data-state") == "playing"
    t1 = ticks(page)
    page.wait_for_timeout(1500)
    slow = ticks(page) - t1
    assert slow <= 4, f"{slow} ticks in 1.5 s at 1 tick/s"
    # fastest stop: many ticks in the same time
    page.keyboard.press("End")
    assert page.locator("#speed-out").text_content() == "50 ticks/s"
    t2 = ticks(page)
    page.wait_for_timeout(1500)
    fast = ticks(page) - t2
    assert fast >= 15 and fast > slow * 3, (slow, fast)


def test_sr_latch_feedback_without_overflow(open_page, setup):
    """CP2: Successfully build and simulate a feedback circuit (e.g., an SR-Latch) without stack overflow or freezing."""
    page = ready(open_page)
    s_in, r_in = add(page, setup, "INPUT"), add(page, setup, "INPUT")
    q, nq = add(page, setup, "NOR"), add(page, setup, "NOR")
    led = add(page, setup, "LED")
    # cross-coupled NOR latch: Q = NOR(R, Q'), Q' = NOR(S, Q)
    wire(page, r_in, q, 0, setup)
    wire(page, s_in, nq, 0, setup)
    wire(page, nq, q, 1, setup)
    wire(page, q, nq, 1, setup)
    wire(page, q, led, 0, setup)
    press(page, setup, part(page, s_in))                      # set
    wait_state(page, f'.part[data-id="{led}"]', "1")
    press(page, setup, part(page, s_in))                      # release S: the latch remembers
    page.wait_for_function("t => Number(document.querySelector('#count-ticks').textContent) > t + 5", arg=ticks(page))
    assert node_states(page, [q, nq, led]) == ["1", "0", "1"]
    press(page, setup, part(page, r_in))                      # reset
    wait_state(page, f'.part[data-id="{led}"]', "0")
    press(page, setup, part(page, r_in))                      # release R: stays reset
    page.wait_for_function("t => Number(document.querySelector('#count-ticks').textContent) > t + 5", arg=ticks(page))
    assert node_states(page, [q, nq, led]) == ["0", "1", "0"]
    # Step through the latch while paused: each step is exactly one tick and the loop stays responsive.
    press(page, setup, page.locator("#play"))
    press(page, setup, part(page, s_in))
    before = node_states(page, [q, nq])
    assert before == ["0", "1"]
    page.keyboard.press("s")
    assert node_states(page, [q, nq]) == ["0", "1"]   # tick 1: the toggle drives S; Q' still read the old S wire
    page.keyboard.press("s")
    assert node_states(page, [q, nq]) == ["0", "0"]   # tick 2: Q' drops, Q still reads the old Q' wire
    page.keyboard.press("s")
    assert node_states(page, [q, nq]) == ["1", "0"]   # tick 3: Q rises from the buffered Q'
    # at top speed the feedback circuit keeps ticking: no freeze, no "Maximum call stack size exceeded" (console is checked)
    page.locator("#speed").focus()
    page.keyboard.press("End")
    page.keyboard.press("p")
    page.wait_for_function("t => Number(document.querySelector('#count-ticks').textContent) > t + 20", arg=ticks(page), timeout=10000)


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
