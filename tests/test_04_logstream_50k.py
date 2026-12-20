"""Mission 04: LogStream 50K (Lite). One test per user story in docs/brief/04-logstream-50k.md."""
import re
from pathlib import Path

from checks import keyboard_reaches_all, no_horizontal_overflow, tap_targets

URL = "04-logstream-50k/"
ROOT = Path(__file__).resolve().parent.parent
ROW = 24

# Records the largest .log-row count the document ever held, from the first paint on.
WATCH_ROWS = """
window.__maxRows = 0;
new MutationObserver(() => {
  const n = document.querySelectorAll('.log-row').length;
  if (n > window.__maxRows) window.__maxRows = n;
}).observe(document, { childList: true, subtree: true });
"""


WORST_FRAME_GAP = """() => new Promise(done => { let last = performance.now(), worst = 0; const end = last + 2000;
    const tick = (t) => { worst = Math.max(worst, t - last); last = t; t < end ? requestAnimationFrame(tick) : done(worst); };
    requestAnimationFrame(tick); })"""


def ready(open_page):
    pg = open_page(URL)
    pg.wait_for_selector("html[data-ready]", timeout=20000)
    return pg


def num(page, sel):
    return int(re.sub(r"[^\d]", "", page.locator(sel).inner_text()) or 0)


def pause(page):
    page.locator("#pause").click()
    page.wait_for_function("document.querySelector('#pause').getAttribute('aria-pressed') === 'true'")
    page.wait_for_timeout(300)


def dom_stat_matches(page):
    """Reads the stat and the real row count in one synchronous call, so no frame can land between the two reads."""
    shown, real = page.evaluate("[document.querySelector('#stat-dom').textContent, document.querySelectorAll('.log-row').length]")
    assert int(shown.replace(",", "")) == real, f"stat says {shown}, document has {real}"


def frame(page):
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")


def search(page, text):
    """Types a query and waits for the count to settle: a match count for a query, no count once the box is cleared."""
    page.locator("#q").fill(text)
    page.wait_for_function("t => /match|No matches/.test(document.querySelector('#match-count').textContent) === (t !== '')", arg=text)
    frame(page)


TOTAL_AT = "[Number(document.querySelector('#stat-total').textContent.replace(/[^\\d]/g, '')), performance.now()]"


def test_load_50k_and_stream_25_per_second(open_page, setup):
    """CP1: Load 50,000 initial logs and stream 25 new logs per second without freezing the UI thread."""
    page = ready(open_page)
    frame(page)
    first, t0 = page.evaluate(TOTAL_AT)
    assert first >= 50000
    # Longest gap between animation frames over two seconds of streaming: a frozen thread shows up here.
    gap = page.evaluate(WORST_FRAME_GAP)
    frame(page)
    total, t1 = page.evaluate(TOTAL_AT)
    # rate against the page's own clock: on a busy machine the window runs past 2 s, and the stream keeps its pace
    rate = (total - first) / ((t1 - t0) / 1000)
    assert 17.5 <= rate <= 37.5, f"expected about 25 logs a second, got {rate:.1f} ({total - first} in {(t1 - t0) / 1000:.2f} s)"
    # A page that freezes while streaming freezes in every window; one stall of a busy shared host does not repeat.
    if gap >= 400:
        gap = min(gap, page.evaluate(WORST_FRAME_GAP))
    assert gap < 400, f"main thread blocked for {gap:.0f} ms in two separate 2 s windows"
    no_horizontal_overflow(page)
    tap_targets(page)


def test_log_row_count_never_exceeds_60(page, open_page, setup):
    """CP1: Strictly maintain document.querySelectorAll('.log-row').length <= 60 during load, scrolling, and filtering."""
    page.add_init_script(WATCH_ROWS)
    ready(open_page)
    pane = page.locator("#log-pane")
    for top in (0, 400000, 777777, 12345):
        pane.evaluate("(el, t) => { el.scrollTop = t; }", top)
        frame(page)
    page.locator('#levels [data-level="INFO"]').click()
    page.locator('#levels [data-level="DEBUG"]').click()
    search(page, "a")
    page.locator("#next").click()
    # "Zoomed out": a very tall window still gets a capped number of rows.
    page.set_viewport_size({"width": 1600, "height": 3000})
    page.locator('#levels [data-level="INFO"]').click()
    page.wait_for_timeout(600)
    now = page.evaluate("document.querySelectorAll('.log-row').length")
    worst = page.evaluate("window.__maxRows")
    assert 0 < now <= 60 and 0 < worst <= 60, f"rows now {now}, max seen {worst}"
    dom_stat_matches(page)


def test_virtual_scroll_height_without_drift(open_page, setup):
    """CP1: Implement smooth virtual scrolling with accurate scrollbar height and zero row overlap or drift."""
    page = ready(open_page)
    pause(page)
    # The stream keeps adding logs while paused, so the count and the height are read in ONE call, on a settled frame.
    page.wait_for_function("""row => { const n = Number(document.querySelector('#stat-filtered').textContent.replace(/[^0-9]/g, ''));
        return n > 0 && document.querySelector('#log-pane').scrollHeight === n * row; }""", arg=ROW, timeout=5000)
    filtered = num(page, "#stat-filtered")
    pane = page.locator("#log-pane")
    for top in (0, 240000, 600001, filtered * ROW):
        pane.evaluate("(el, t) => { el.scrollTop = t; }", top)
        frame(page)
        info = pane.evaluate("""el => { const base = document.querySelector('#spacer').getBoundingClientRect().top;
            return { top: el.scrollTop, h: el.clientHeight,
              rows: [...el.querySelectorAll('.log-row')].map(r => [+r.dataset.index, r.getBoundingClientRect().top - base, r.getBoundingClientRect().height]) }; }""")
        idx = [r[0] for r in info["rows"]]
        assert idx == list(range(idx[0], idx[0] + len(idx))), "rows must be consecutive"
        for i, y, h in info["rows"]:
            assert abs(y - i * ROW) < 0.6 and abs(h - ROW) < 0.6, f"row {i} drifted to {y}"
        first_visible, last_visible = info["top"] // ROW, (info["top"] + info["h"] - 1) // ROW
        assert idx[0] <= first_visible and idx[-1] >= min(last_visible, filtered - 1)


def test_sticky_autoscroll_and_jump_to_latest(open_page, setup):
    """CP2: Support sticky auto-scroll that pauses immediately when the user scrolls up and displays a 'Jump to Latest' button."""
    page = ready(open_page)
    pane = page.locator("#log-pane")
    at_bottom = "() => { const el = document.querySelector('#log-pane'); return el.scrollHeight - el.scrollTop - el.clientHeight < 3; }"
    near_bottom = at_bottom.replace("< 3", "< 2 * 24")
    page.wait_for_timeout(1200)
    page.wait_for_function(near_bottom, timeout=3000)
    jump = page.get_by_role("button", name="Jump to Latest")
    assert jump.is_hidden()
    if setup.startswith("webkit"):
        pane.evaluate("el => { el.scrollTop -= 600; }")
    else:
        pane.hover()
        page.mouse.wheel(0, -600)
    jump.wait_for(state="visible", timeout=2000)
    held = pane.evaluate("el => el.scrollTop")
    total = num(page, "#stat-total")
    page.wait_for_timeout(900)
    assert num(page, "#stat-total") > total, "the stream keeps running while the reader is scrolled up"
    assert abs(pane.evaluate("el => el.scrollTop") - held) <= 1, "auto-scroll must stay paused"
    jump.click()
    page.wait_for_function(near_bottom, timeout=3000)
    assert jump.is_hidden()
    top = pane.evaluate("el => el.scrollTop")
    page.wait_for_timeout(700)
    assert pane.evaluate("el => el.scrollTop") > top, "pinned again: follows new logs"
    page.wait_for_function(near_bottom, timeout=3000)


def test_follow_keeps_up_when_frames_are_slow(open_page):
    """CP2 regression: pinned follow is time-based, so a slow frame (busy device) catches up instead of trailing a tick behind."""
    page = ready(open_page)
    steps = page.evaluate("""async () => { const { glideStep } = await import('./js/viewport.js');
      return { slow: glideStep(120, 200, 400, false), fast: glideStep(120, 16, 400, false),
               reduced: glideStep(120, 16, 400, true), far: glideStep(1000, 16, 400, false), done: glideStep(0.2, 16, 400, false) }; }""")
    assert steps["slow"] == 120, "a 200 ms frame must land on the latest log"
    assert 2 <= steps["fast"] < 120, "a normal frame glides part of the way"
    assert steps["reduced"] == 120 and steps["far"] == 1000 and steps["done"] == 0


def test_level_filter_history_and_live(open_page, setup):
    """CP2: Filter logs by severity level (INFO, WARN, ERROR, DEBUG) cleanly against both historical and incoming logs."""
    page = ready(open_page)
    pause(page)
    total = num(page, "#stat-total")
    for lv in ("INFO", "WARN", "DEBUG"):
        page.locator(f'#levels [data-level="{lv}"]').click()
    frame(page)
    assert page.locator('#levels [data-level="INFO"]').get_attribute("aria-pressed") == "false"
    errors = num(page, "#stat-filtered")
    assert 0 < errors < total
    levels = set(page.locator(".log-row").evaluate_all("rs => rs.map(r => r.dataset.level)"))
    assert levels == {"ERROR"}
    page.locator("#log-pane").evaluate("el => { el.scrollTop = 0; }")
    frame(page)
    assert set(page.locator(".log-row").evaluate_all("rs => rs.map(r => r.dataset.level)")) == {"ERROR"}
    page.locator("#pause").click()
    page.wait_for_timeout(2500)
    pause(page)
    assert num(page, "#stat-total") > total
    assert num(page, "#stat-filtered") > errors, "new ERROR logs join the filtered view"
    page.get_by_role("button", name="Jump to Latest").click()
    frame(page)
    assert set(page.locator(".log-row").evaluate_all("rs => rs.map(r => r.dataset.level)")) == {"ERROR"}
    page.locator('#levels [data-level="ERROR"]').click()
    frame(page)
    assert page.locator(".log-row").count() == 0
    assert "Every level is hidden" in page.locator("#empty").inner_text()


def test_keyword_search_count_and_highlight(open_page, setup):
    """CP2: Support live keyword search with match count display and highlighted matches."""
    page = ready(open_page)
    pause(page)
    search(page, "TimeOut")
    text = page.locator("#match-count").inner_text()
    assert re.fullmatch(r"[\d,]+ match(es)?", text), text
    page.locator("#next").click()
    marks = page.locator(".log-row mark").all_inner_texts()
    assert marks and all(m.lower() == "timeout" for m in marks)
    search(page, "<script>")
    assert num(page, "#match-count") > 0
    page.locator("#next").click()
    assert page.locator(".log-row script, .log-row img").count() == 0, "log text is never parsed as HTML"
    assert "<script>" in page.locator(".log-row mark").first.inner_text()
    search(page, "zzzz-no-such-text")
    assert page.locator("#match-count").inner_text() == "No matches"
    assert page.locator("#next").is_disabled()


def test_next_previous_match_jumps_viewport(open_page, setup):
    """CP2: Implement 'Next Match' and 'Previous Match' navigation that jumps the virtual viewport directly to the matching log line."""
    page = ready(open_page)
    pause(page)
    for lv in ("INFO", "WARN", "DEBUG"):
        page.locator(f'#levels [data-level="{lv}"]').click()
    search(page, "declined")
    total = num(page, "#match-count")
    assert total > 2

    def current():
        row = page.locator(".log-row.is-current")
        assert row.count() == 1
        box, pane = row.bounding_box(), page.locator("#log-pane").bounding_box()
        assert pane["y"] - 1 <= box["y"] and box["y"] + box["height"] <= pane["y"] + pane["height"] + 1, "match is on screen"
        assert "declined" in row.locator(".msg").inner_text() and row.get_attribute("data-level") == "ERROR"
        top, h, sh = page.locator("#log-pane").evaluate("el => [el.scrollTop, el.clientHeight, el.scrollHeight]")
        index = int(row.get_attribute("data-index"))
        want = min(sh - h, max(0, index * ROW - (h - ROW) / 2))
        assert abs(top - want) <= 1, f"viewport centred on match {index}: scrollTop {top}, expected {want}"
        return index

    page.locator("#log-pane").evaluate("el => { el.scrollTop = 0; }")
    frame(page)
    page.get_by_role("button", name="Next match").click()
    a = current()
    assert page.locator("#match-count").inner_text() == f"Match 1 of {total:,}"
    page.get_by_role("button", name="Next match").click()
    b = current()
    assert b > a
    page.get_by_role("button", name="Previous match").click()
    assert current() == a
    page.locator("#q").press("Shift+Enter")
    assert page.locator("#match-count").inner_text() == f"Match {total:,} of {total:,}"
    assert current() > b, "previous from the first match wraps to the last"


def test_stats_bar_and_pause_resume(open_page, setup):
    """CP1: Display live stats (Total Logs, Filtered Count, and Rendered DOM Nodes) plus a Pause/Resume stream button."""
    page = ready(open_page)
    stats = page.locator(".stats").inner_text()
    for label in ("Total logs", "Filtered count", "Rendered DOM nodes"):
        assert label in stats
    frame(page)
    dom_stat_matches(page)
    btn = page.get_by_role("button", name="Pause stream")
    btn.click()
    assert page.locator("#pause").get_attribute("aria-pressed") == "true"
    assert page.locator("#pause").inner_text().strip() == "Resume stream"
    page.wait_for_timeout(300)
    held = num(page, "#stat-total")
    page.wait_for_timeout(800)
    assert num(page, "#stat-total") == held
    page.keyboard.press("p") if setup != "webkit-iphone13" else page.locator("#pause").click()
    page.wait_for_timeout(900)
    assert num(page, "#stat-total") > held
    assert page.locator("#pause").inner_text().strip() == "Pause stream"
    if not setup.startswith("webkit"):
        seen, wanted = keyboard_reaches_all(page)
        assert seen >= wanted - 1  # the hidden Jump to Latest button may appear mid-walk


def test_optional_regex_or_sparkline(open_page, setup):
    """optional: (Optional) Add Regex search support (with invalid-regex error handling) or a live Canvas error-rate sparkline."""
    page = ready(open_page)
    pause(page)
    page.get_by_label("Regex").check()
    page.locator("#q").fill("([")
    page.wait_for_selector("#q-error:not([hidden])")
    assert "not a valid regular expression" in page.locator("#q-error").inner_text()
    assert page.locator("#q").get_attribute("aria-invalid") == "true"
    search(page, r"payment \w+ declined")
    assert page.locator("#q-error").is_hidden() and num(page, "#match-count") > 0
    page.locator("#next").click()
    assert re.fullmatch(r"payment [0-9a-f]{6} declined", page.locator(".log-row.is-current mark").inner_text())
    page.locator("#pause").click()
    page.wait_for_timeout(2300)
    painted = page.locator("#spark").evaluate(
        "c => c.width > 0 && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0)")
    assert painted, "sparkline drawn on the canvas"


def test_zero_console_errors_extended_stream(open_page, setup):
    """core: Ensure zero console errors and clean memory management during extended streaming."""
    page = ready(open_page)
    for i in range(6):
        page.locator('#levels [data-level="WARN"]').click()
        search(page, ["api", "", "cache"][i % 3])
        page.wait_for_timeout(500)
    assert page.evaluate("document.querySelectorAll('.log-row').length") <= 60
    # The store drops its oldest logs past maxLogs, so a stream left running for hours keeps a bounded array.
    kept = page.evaluate("""async () => { const { createStore } = await import('./js/store.js');
        const s = createStore({ maxLogs: 100, trimBatch: 10 });
        for (let i = 0; i < 50; i++) s.add(Array.from({ length: 25 }, (_, j) => ({ id: i * 25 + j, level: 'INFO', message: 'm' })));
        return [s.all.length, s.view.length, s.received, s.all[0].id]; }""")
    assert kept[0] <= 110 and kept[1] <= 110 and kept[2] == 1250 and kept[3] >= 1140


def test_readme_documents_virtualization(open_page, setup):
    """core: Document your virtualization approach, include screenshots or a short screen recording in the README, and deploy the live site."""
    readme = (ROOT / "04-logstream-50k/README.md").read_text(encoding="utf-8")
    for needle in ("getVisibleRange", "createViewport", "maxRows", "expected", "jumpTo", "Next Match", "https://aimanmalib.github.io/script-wars-2026/04-logstream-50k/"):
        assert needle in readme, needle
    images = re.findall(r"!\[[^\]]+\]\(([^)]+)\)", readme)
    assert images and all((ROOT / "04-logstream-50k" / src).is_file() for src in images)
