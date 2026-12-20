"""Mission 05: GateCraft (Lite), optional story 10 (Undo/Redo) and the first visit that opens on a demo circuit.

Shares the board helpers of test_05_gatecraft.py.
"""
from checks import no_horizontal_overflow
from test_05_gatecraft import add, cell, drag, part, press, ready, wire


def counts(page):
    return page.evaluate("() => [document.querySelectorAll('.part').length, document.querySelectorAll('.wire').length]")


def wait_counts(page, parts, wires):
    page.wait_for_function("([p, w]) => document.querySelectorAll('.part').length === p && document.querySelectorAll('.wire').length === w",
                           arg=[parts, wires])


def test_optional_clock_undo_or_timing_diagram(open_page, setup):
    """optional: (Optional) Add a Clock Pulse component, Undo/Redo, or a live square-wave Timing Diagram."""
    page = ready(open_page)
    undo, redo, clear = page.locator("#undo"), page.locator("#redo"), page.locator("#clear")
    assert undo.is_disabled() and redo.is_disabled() and clear.is_disabled()
    a = add(page, setup, "INPUT")
    b = add(page, setup, "LED")
    wire(page, a, b, 0, setup)
    wait_counts(page, 2, 1)
    # the buttons step back one edit at a time and forward again
    press(page, setup, undo)
    wait_counts(page, 2, 0)
    assert "Undid" in page.locator("#status").inner_text()
    press(page, setup, redo)
    wait_counts(page, 2, 1)
    # Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z do the same from anywhere on the page
    page.keyboard.press("Control+z")
    wait_counts(page, 2, 0)
    page.keyboard.press("Control+z")
    wait_counts(page, 1, 0)
    page.keyboard.press("Control+y")
    wait_counts(page, 2, 0)
    page.keyboard.press("Control+Shift+z")
    wait_counts(page, 2, 1)
    assert redo.is_disabled()
    # a drag across several cells is one step, and undo puts the part back where it was
    start = cell(page, b)
    drag(page, b, 3 * 20, 0)
    page.wait_for_function("([id, x]) => !document.querySelector(`.part[data-id='${id}']`).getAttribute('transform').startsWith(`translate(${x} `)",
                           arg=[b, start[0] * 20])
    page.keyboard.press("Control+z")
    page.wait_for_function("([id, x]) => document.querySelector(`.part[data-id='${id}']`).getAttribute('transform').startsWith(`translate(${x} `)",
                           arg=[b, start[0] * 20])
    # Clear board is one step too; a new edit after undo drops the redo steps
    press(page, setup, clear)
    wait_counts(page, 0, 0)
    assert page.locator("#empty").is_visible()
    press(page, setup, undo)
    wait_counts(page, 2, 1)
    press(page, setup, undo)
    wait_counts(page, 2, 0)
    assert not redo.is_disabled()
    add(page, setup, "NOT")
    wait_counts(page, 3, 0)
    assert redo.is_disabled()
    # toggling an input is using the circuit, not an edit: it adds no step
    press(page, setup, undo)
    wait_counts(page, 2, 0)
    press(page, setup, part(page, a))
    page.wait_for_function("id => document.querySelector(`.part[data-id='${id}']`).dataset.state === '1'", arg=a)
    assert not redo.is_disabled()
    no_horizontal_overflow(page)


def test_first_visit_opens_on_the_sr_latch_demo(open_page, setup):
    """A first visit with nothing saved opens on the SR latch demo with a hint; Clear board starts from scratch and sticks."""
    page = ready(open_page, first_visit=True)
    wait_counts(page, 6, 6)
    assert "SR latch" in page.locator("#status").inner_text()
    assert page.locator("#empty").is_hidden()
    assert page.locator("#undo").is_disabled()
    press(page, setup, page.locator("#clear"))
    wait_counts(page, 0, 0)
    page.reload(wait_until="networkidle")
    page.wait_for_selector("html[data-ready]")
    page.wait_for_timeout(300)
    assert counts(page) == [0, 0]


def led_state(page, pid):
    return page.locator(f'.part[data-id="{pid}"]').get_attribute("data-state")


def test_clock_pulse_flips_every_half_period_and_steps(open_page, setup):
    """optional: a Clock pulse part drives a lamp on its own, and Pause / Step advance it one tick at a time."""
    page = ready(open_page)
    clk = add(page, setup, "CLOCK")
    led = add(page, setup, "LED")
    wire(page, clk, led, 0, setup)
    page.wait_for_function("id => document.querySelector(`.part[data-id='${id}']`).dataset.state === '1'", arg=led, timeout=5000)
    page.wait_for_function("id => document.querySelector(`.part[data-id='${id}']`).dataset.state === '0'", arg=led, timeout=5000)
    # paused, the clock only moves on Step; it holds each level for clockHalfTicks ticks (5 in js/config.js)
    press(page, setup, page.locator("#play"))
    seen = []
    for _ in range(20):
        page.keyboard.press("s")
        seen.append(led_state(page, clk))
    runs, last, n = [], seen[0], 0
    for v in seen:
        if v == last:
            n += 1
        else:
            runs.append(n)
            last, n = v, 1
    assert runs[1:] and all(r == 5 for r in runs[1:]), seen


def test_clock_and_full_adder_demos(open_page, setup):
    """The clock blinker demo alternates its two lamps; the full adder demo adds A + B + Cin."""
    page = ready(open_page)
    btn = page.locator('#presets [data-preset="blinker"]')
    btn.wait_for(timeout=10000)
    press(page, setup, btn)
    wait_counts(page, 4, 3)
    labels = page.evaluate("""() => Object.fromEntries([...document.querySelectorAll('.part')]
        .map(g => [g.querySelector('.label')?.textContent || g.dataset.type, g.dataset.id]))""")
    a, b = labels["A"], labels["B"]
    page.wait_for_function("([a, b]) => { const s = id => document.querySelector(`.part[data-id='${id}']`).dataset.state;"
                           " return s(a) === '1' && s(b) === '0'; }", arg=[a, b], timeout=5000)
    page.wait_for_function("([a, b]) => { const s = id => document.querySelector(`.part[data-id='${id}']`).dataset.state;"
                           " return s(a) === '0' && s(b) === '1'; }", arg=[a, b], timeout=5000)
    press(page, setup, page.locator('#presets [data-preset="full-adder"]'))
    wait_counts(page, 10, 12)
    labels = page.evaluate("""() => Object.fromEntries([...document.querySelectorAll('.part')]
        .map(g => [g.querySelector('.label')?.textContent || g.dataset.id, g.dataset.id]))""")
    for name in ("A", "B", "Cin"):
        press(page, setup, part(page, labels[name]))
        page.wait_for_function("id => document.querySelector(`.part[data-id='${id}']`).dataset.state === '1'", arg=labels[name])
    # 1 + 1 + 1 = 11 in binary: Sum 1, Cout 1
    for name in ("Sum", "Cout"):
        page.wait_for_function("id => document.querySelector(`.part[data-id='${id}']`).dataset.state === '1'", arg=labels[name], timeout=5000)
    press(page, setup, part(page, labels["Cin"]))
    page.wait_for_function("id => document.querySelector(`.part[data-id='${id}']`).dataset.state === '0'", arg=labels["Sum"], timeout=5000)
    assert led_state(page, labels["Cout"]) == "1"


def test_timing_diagram_traces_inputs_clock_and_leds(open_page, setup):
    """optional: a live square-wave timing diagram, one row per toggle, clock and LED, that follows Pause and Step."""
    page = ready(open_page)
    assert page.locator(".timing-empty").is_visible()
    clk = add(page, setup, "CLOCK")
    led = add(page, setup, "LED")
    add(page, setup, "AND")                                    # gates are not traced
    wire(page, clk, led, 0, setup)
    page.wait_for_function("() => document.querySelectorAll('#timing .trace').length === 2")
    assert page.locator(".timing-empty").is_hidden()
    assert sorted(page.eval_on_selector_all("#timing .trace", "ts => ts.map(t => t.dataset.type)")) == ["CLOCK", "LED"]
    # the clock row is a square wave: its path climbs and falls
    page.wait_for_function("id => (document.querySelector(`#timing .trace[data-id='${id}'] .trace-wave`).getAttribute('d').match(/V/g) || []).length > 12", arg=clk, timeout=8000)
    # paused, the diagram stands still; each Step adds exactly one sample
    press(page, setup, page.locator("#play"))
    sel = f"#timing .trace[data-id='{clk}'] .trace-wave"
    still = page.locator(sel).get_attribute("d")
    page.wait_for_timeout(600)
    assert page.locator(sel).get_attribute("d") == still
    flips = []
    for _ in range(13):                                         # not a whole number of clock periods, so the wave shifts
        page.keyboard.press("s")
        flips.append(page.locator(sel).get_attribute("data-last"))
    assert page.locator(sel).get_attribute("d") != still
    assert flips[:10].count("1") == 5 and flips[:10].count("0") == 5, flips
    # deleting a part drops its row
    part(page, led).focus()
    page.keyboard.press("Delete")
    page.wait_for_function("() => document.querySelectorAll('#timing .trace').length === 1")
    no_horizontal_overflow(page)
