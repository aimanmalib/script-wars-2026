"""Mission 02: PixelReplay. One test per user story in docs/brief/02-pixel-replay.md.

Strokes are real mouse moves over the grid. Replay timing is read from the delays the page passes to setTimeout,
not from the wall clock, so a busy test machine cannot change a result.
"""
import re
from pathlib import Path

from checks import keyboard_reaches_all, no_horizontal_overflow, tap_targets

URL = "02-pixel-replay/"
ROOT = Path(__file__).resolve().parent.parent
KEY = "pixelreplay.state.v1"
SIZE = 16
RED, BLUE = "#ff2f00", "#1f5eff"
SPY = """window.__delays = []; const _st = window.setTimeout;
window.setTimeout = function (fn, ms, ...a) { window.__delays.push(ms); return _st.call(window, fn, ms, ...a); };"""


def ready(page, open_page, init=""):
    if init:
        page.add_init_script(init)
    open_page(URL)
    page.wait_for_selector("html[data-ready]", timeout=20000)
    return page


def center(page, i):
    box = page.locator(f'#board .cell[data-i="{i}"]').bounding_box()
    return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2


def stroke(page, cells):
    """Press on the first cell, glide through the others, release on the last (the board is scrolled into view first)."""
    page.evaluate("() => document.querySelector('#board').scrollIntoView({ block: 'center', behavior: 'instant' })")
    page.mouse.move(*center(page, cells[0]))
    page.mouse.down()
    for i in cells[1:]:
        page.mouse.move(*center(page, i), steps=3)
    page.mouse.up()


def click_cell(page, i):
    stroke(page, [i])


def colours(page):
    return page.evaluate("() => [...document.querySelectorAll('#board .cell')].map(c => c.dataset.c || null)")


def counts(page):
    return page.evaluate("() => [+document.querySelector('#undo').dataset.count, +document.querySelector('#redo').dataset.count]")


def pick(page, colour):
    page.locator(f'.swatch[data-color="{colour}"]').click()


def saved(page):
    return page.evaluate(f"() => JSON.parse(localStorage.getItem('{KEY}'))")


def wait_saved(page, predicate_js):
    page.wait_for_function(f"() => {{ const s = JSON.parse(localStorage.getItem('{KEY}') || 'null'); return !!s && ({predicate_js}); }}")


def replay_to_end(page):
    page.locator("#replay").click()
    page.wait_for_selector("#studio[data-replaying=true]")
    page.wait_for_selector("#studio[data-replaying=false]", timeout=30000)


def test_grid_16x16_uses_event_delegation(page, open_page, setup):
    """core: Render a 16×16 interactive pixel grid using CSS Grid and Vanilla JS event delegation."""
    spy = """window.__ls = []; const _a = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (t, f, o) { window.__ls.push([this, t]); return _a.call(this, t, f, o); };"""
    ready(page, open_page, spy)
    info = page.evaluate("""() => { const b = document.querySelector('#board');
        const on = (el) => window.__ls.filter(([t]) => t === el).map(([, type]) => type);
        return { cells: b.querySelectorAll('.cell').length, display: getComputedStyle(b).display,
                 cols: getComputedStyle(b).gridTemplateColumns.trim().split(/\\s+/).length,
                 onCells: window.__ls.filter(([t]) => t.classList && t.classList.contains('cell')).length,
                 onBoard: on(b) }; }""")
    assert info["cells"] == SIZE * SIZE and info["display"] == "grid" and info["cols"] == SIZE
    assert info["onCells"] == 0, "no listener may be attached to a single cell"
    assert {"pointerdown", "pointermove", "keydown"} <= set(info["onBoard"])
    click_cell(page, 0)
    assert colours(page)[0] == RED


def test_click_and_drag_paint_stops_outside_grid(page, open_page, setup):
    """core: Support both click and click-and-drag painting smoothly, stopping cleanly if the pointer is released outside the grid."""
    ready(page, open_page)
    click_cell(page, 40)
    page.mouse.move(*center(page, 0))
    page.mouse.down()
    page.mouse.move(*center(page, 4), steps=2)        # a fast move: the cells in between are filled in too
    head = page.locator(".head h1").bounding_box()
    page.mouse.move(head["x"] + 5, head["y"] + 5, steps=4)
    page.mouse.up()                                    # released outside the grid
    page.mouse.move(*center(page, 20), steps=4)        # button up: hovering must not paint
    page.mouse.move(*center(page, 22), steps=4)
    c = colours(page)
    assert [c[i] for i in range(5)] == [RED] * 5 and c[40] == RED
    assert c[20] is None and c[21] is None and c[22] is None
    assert counts(page) == [2, 0], "one click + one drag = two undo steps"
    assert page.evaluate("() => document.querySelector('#board').getAttribute('aria-disabled')") == "false"


def test_palette_color_picker_and_eraser(page, open_page, setup):
    """core: Provide a color palette, custom <input type='color'> picker, and an Eraser tool."""
    ready(page, open_page)
    assert page.locator(".swatch").count() >= 8 and page.locator("input[type=color]#picker").count() == 1
    pick(page, BLUE)
    click_cell(page, 1)
    page.evaluate("() => { const p = document.querySelector('#picker'); p.value = '#12ab34'; p.dispatchEvent(new Event('input', { bubbles: true })); }")
    click_cell(page, 2)
    assert page.locator('#board .cell[data-i="1"]').evaluate("c => getComputedStyle(c).backgroundColor") == "rgb(31, 94, 255)"
    assert colours(page)[1:3] == [BLUE, "#12ab34"]
    page.locator('.tool[data-tool="erase"]').click()
    assert page.locator('.tool[data-tool="erase"]').get_attribute("aria-checked") == "true"
    stroke(page, [1, 2])
    assert colours(page)[1:3] == [None, None]
    page.keyboard.press("b")
    assert page.locator('.tool[data-tool="paint"]').get_attribute("aria-checked") == "true"


def test_undo_redo_buttons_and_shortcuts(page, open_page, setup):
    """core: Implement working Undo and Redo buttons (plus Ctrl+Z / Ctrl+Y shortcuts)."""
    ready(page, open_page)
    line = [16 * 3 + x for x in range(5)]
    stroke(page, line)
    painted = colours(page)
    page.locator("#undo").click()
    assert all(c is None for c in colours(page)), "Undo removes the whole stroke, not one cell"
    page.locator("#redo").click()
    assert colours(page) == painted
    page.keyboard.press("Control+z")
    assert all(c is None for c in colours(page))
    page.keyboard.press("Control+y")
    assert colours(page) == painted
    page.keyboard.press("Control+z")
    page.keyboard.press("Control+Shift+z")
    assert colours(page) == painted and counts(page) == [1, 0]
    assert page.locator("#redo").is_disabled()


def test_new_edit_clears_redo_stack(page, open_page, setup):
    """core: Clear the Redo stack automatically whenever the user paints a new pixel after undoing."""
    ready(page, open_page)
    click_cell(page, 10)
    click_cell(page, 11)
    page.locator("#undo").click()
    assert counts(page) == [1, 1] and page.locator("#redo").is_enabled()
    click_cell(page, 12)
    assert counts(page) == [2, 0] and page.locator("#redo").is_disabled()
    wait_saved(page, "s.undo.length === 2")
    assert saved(page)["redo"] == []
    page.keyboard.press("Control+y")
    assert colours(page)[11] is None


def test_replay_animates_from_blank_grid(page, open_page, setup):
    """core: Record every paint action in order and implement a 'Replay' button that animates the artwork from a blank grid."""
    ready(page, open_page)
    page.locator('.speed input[value="4"]').check()
    stroke(page, [0, 1, 2])
    pick(page, BLUE)
    stroke(page, [32, 33])
    page.locator("#undo").click()                       # undo is part of the time-lapse too
    stroke(page, [64, 65])
    final = colours(page)
    page.evaluate("""() => { window.__seen = []; window.__blank = null;
        new MutationObserver((ms) => { for (const m of ms) if (m.attributeName === 'data-c' && m.target.dataset.c)
            window.__seen.push(+m.target.dataset.i); }).observe(document.querySelector('#board'), { subtree: true, attributes: true });
        document.querySelector('#replay').addEventListener('click', () => queueMicrotask(() => {
            window.__blank = document.querySelectorAll('#board .cell[data-c]').length; })); }""")
    replay_to_end(page)
    assert page.evaluate("window.__blank") == 0, "replay starts from a blank grid"
    seen = page.evaluate("window.__seen")
    assert seen[:3] == [0, 1, 2] and seen[3:5] == [32, 33] and seen[5:7] == [64, 65], seen
    assert colours(page) == final
    assert page.locator("#tape li").count() == 4


def test_replay_speeds_and_edit_lock(page, open_page, setup):
    """core: Support at least 2 replay speeds (1x and 2x or 4x) and prevent editing while replay is active."""
    ready(page, open_page, SPY)
    assert page.locator(".speed input").count() >= 2
    page.keyboard.press("f")
    click_cell(page, 0)                                  # 256 cells: about 12 s of replay at 1x
    pick(page, BLUE)                                     # the bucket now holds blue: an unlocked click would repaint all
    page.locator('.speed input[value="1"]').check()
    page.locator("#replay").click()
    page.wait_for_function("() => window.__delays.includes(45)")
    before = counts(page)
    # editing is locked: clicks, drags, shortcuts and tools do nothing until the replay ends
    stroke(page, [200, 201, 202])
    page.keyboard.press("Control+z")
    assert page.locator("#studio").get_attribute("data-replaying") == "true"
    assert counts(page) == before
    assert page.locator('.tool[data-tool="fill"]').is_disabled() and page.locator("#undo").is_disabled()
    page.locator('.speed input[value="4"]').check()      # speed change applies from the next cell
    page.wait_for_selector("#studio[data-replaying=false]", timeout=30000)
    delays = page.evaluate("window.__delays")
    assert 45 / 4 in delays, sorted(set(delays))
    c = colours(page)
    assert all(x == RED for x in c) and counts(page) == before
    page.locator("#replay").click()
    page.wait_for_selector("#studio[data-replaying=true]")
    page.locator("#replay").click()                      # Stop
    page.wait_for_selector("#studio[data-replaying=false]")
    assert colours(page) == c


def test_persist_artwork_and_clear_board(page, open_page, setup):
    """core: Persist the current artwork in localStorage across page reloads and include a 'Clear Board' button."""
    ready(page, open_page)
    stroke(page, [5, 6, 7])
    pick(page, BLUE)
    click_cell(page, 100)
    art = colours(page)
    wait_saved(page, "s.undo.length === 2")
    page.reload(wait_until="networkidle")
    page.wait_for_selector("html[data-ready]")
    assert colours(page) == art and counts(page) == [2, 0]
    page.keyboard.press("Control+z")
    assert colours(page)[100] is None, "the undo history survives a reload"
    page.keyboard.press("Control+y")
    page.locator("#clear").click()
    assert colours(page) == art, "the first press only arms the button"
    page.locator("#clear").click()
    assert all(c is None for c in colours(page))
    wait_saved(page, "s.cells.every(c => c === null)")
    page.reload(wait_until="networkidle")
    page.wait_for_selector("html[data-ready]")
    assert all(c is None for c in colours(page))
    page.keyboard.press("Control+z")
    assert colours(page) == art, "Clear Board is one undo step"


def test_optional_flood_fill_or_png_export(page, open_page, setup):
    """optional: (Optional) Add a Paint Bucket (Flood Fill) tool or Export to PNG button. Both are built."""
    ready(page, open_page)
    pick(page, BLUE)
    stroke(page, [8, 8 + 16 * 15])                      # a wall down column 8
    pick(page, RED)
    page.keyboard.press("f")
    click_cell(page, 0)
    c = colours(page)
    left = [i for i in range(SIZE * SIZE) if i % SIZE < 8]
    right = [i for i in range(SIZE * SIZE) if i % SIZE > 8]
    assert all(c[i] == RED for i in left) and all(c[i] is None for i in right)
    assert counts(page) == [2, 0], "a fill is one undo step"
    with page.expect_download() as dl:
        page.locator("#export").click()
    data = Path(dl.value.path()).read_bytes()
    assert dl.value.suggested_filename == "pixelreplay.png"
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    assert int.from_bytes(data[16:20], "big") == 512 and int.from_bytes(data[20:24], "big") == 512
    page.keyboard.press("Control+z")
    assert all(colours(page)[i] is None for i in left)


def test_zero_console_errors_full_flow(page, open_page, setup):
    """core: Validate the HTML, CSS, and JS code with zero console errors."""
    page.add_init_script(f"localStorage.setItem('{KEY}', '{{broken')")
    ready(page, open_page)                               # unreadable save: starts blank, no error
    assert all(c is None for c in colours(page))
    no_horizontal_overflow(page)
    # grid cells are the drawing surface (WCAG 2.5.8 'essential' exception); every control around them is checked
    tap_targets(page, exempt=("input[type=radio]", "#board .cell"))
    keyboard_reaches_all(page)
    page.locator('#board .cell[data-i="0"]').focus()
    for key in ("ArrowRight", "ArrowRight", "ArrowDown", "Enter", "ArrowRight", " "):
        page.keyboard.press(key)
    assert [i for i, c in enumerate(colours(page)) if c] == [18, 19]
    page.locator('.speed input[value="4"]').check()
    replay_to_end(page)
    with page.expect_download():
        page.locator("#export").click()
    page.locator("#clear").click()
    page.locator("#clear").click()
    assert not any(colours(page))
    no_horizontal_overflow(page)


def test_readme_documents_history_and_replay(open_page, setup):
    """core: Document your Undo/Redo and Replay data structure, include screenshots or a short screen recording in the README, and deploy the live site."""
    readme = (ROOT / "02-pixel-replay/README.md").read_text(encoding="utf-8")
    for needle in ("undoStack", "redoStack", "beginStroke", "createReplay", "floodFill", "Question 1", "Question 2",
                   "https://aimanmalib.github.io/script-wars-2026/02-pixel-replay/"):
        assert needle in readme, needle
    assert "pending" not in readme.lower()
    images = re.findall(r"!\[[^\]]+\]\(([^)]+)\)", readme)
    assert images and all((ROOT / "02-pixel-replay" / src).is_file() for src in images)
    js = "".join(p.read_text(encoding="utf-8") for p in (ROOT / "02-pixel-replay").rglob("*.js"))
    for name in ("beginStroke", "createReplay", "floodFill", "toPng"):
        assert re.search(rf"export (async )?function {name}\b", js), name
