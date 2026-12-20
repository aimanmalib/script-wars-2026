"""Mission 01: CadenceLock (Lite). One test per user story in docs/brief/01-cadence-lock.md.

The page's performance.now() is replaced by a clock the test sets before each key, so every interval is exact.
"""
import hashlib
import json
import re
from pathlib import Path

from checks import keyboard_reaches_all, no_horizontal_overflow, tap_targets

URL = "01-cadence-lock/"
ROOT = Path(__file__).resolve().parent.parent
PHRASE = "cadence lock"
GAPS = [120, 180, 90, 150, 200, 110, 170, 130, 160, 100, 140]
CLOCK = "window.__clock = 0; Object.defineProperty(performance, 'now', { configurable: true, value: () => window.__clock });"


def seeded_profile(gaps=GAPS, phrase=PHRASE):
    profile = {"v": 1, "hash": hashlib.sha256(phrase.encode()).hexdigest(), "length": len(phrase),
               "intervals": gaps, "samples": 3, "createdAt": 0}
    return f"localStorage.setItem('cadencelock.profile.v1', {json.dumps(json.dumps(profile))});"


def ready(page, open_page, seed=True):
    page.add_init_script(CLOCK + (seeded_profile() if seed else ""))
    open_page(URL)
    page.wait_for_selector("html[data-ready]", timeout=20000)
    return page


def type_rhythm(page, sel, text, gaps, start=1000.0):
    page.locator(sel).focus()
    t = start
    for i, ch in enumerate(text):
        if i:
            t += gaps[i - 1]
        page.evaluate("t => { window.__clock = t; }", t)
        page.keyboard.type(ch)
    return t


def attempt(page, gaps, text=PHRASE):
    n = int(page.locator("#verdict").get_attribute("data-attempts") or 0)
    type_rhythm(page, "#unlock-input", text, gaps)
    page.keyboard.press("Enter")
    page.wait_for_function("n => Number(document.querySelector('#verdict').dataset.attempts) === n", arg=n + 1)
    return verdict(page)


def verdict(page):
    return page.evaluate("""() => { const v = document.querySelector('#verdict');
        return { state: v.dataset.state, title: v.querySelector('#v-title').textContent,
                 detail: v.querySelector('#v-detail').textContent, score: v.querySelector('#v-score').textContent }; }""")


def enroll(page, samples):
    done = page.locator("#pips li[data-done=true]").count()
    for i, gaps in enumerate(samples, start=done):
        type_rhythm(page, "#enroll-input", PHRASE, gaps)
        page.keyboard.press("Enter")
        page.wait_for_function("n => document.querySelectorAll('#pips li[data-done=true]').length === n", arg=i + 1)


def gap_texts(page):
    return page.locator("#strip li .visually-hidden").all_inner_texts()


def set_tolerance(page, value):
    page.locator("#tolerance").focus()
    current = int(page.locator("#tolerance").input_value())
    for _ in range(abs(value - current)):
        page.keyboard.press("ArrowRight" if value > current else "ArrowLeft")
    assert int(page.locator("#tolerance").input_value()) == value


def test_enroll_three_repetitions_persists_profile(page, open_page, setup):
    """core: Allow users to enroll a custom passphrase across 3 successful repetitions and persist the rhythm profile in localStorage."""
    ready(page, open_page, seed=False)
    assert page.locator("#unlock-input").is_disabled()
    enroll(page, [GAPS])
    # A different passphrase is not counted as a repetition.
    type_rhythm(page, "#enroll-input", "cadence lokk", GAPS)
    page.keyboard.press("Enter")
    page.wait_for_function("/not the same passphrase/.test(document.querySelector('#enroll-msg').textContent)")
    assert page.locator("#pips li[data-done=true]").count() == 1
    enroll(page, [[g + 30 for g in GAPS], [g + 60 for g in GAPS]])
    saved = page.evaluate("localStorage.getItem('cadencelock.profile.v1')")
    profile = json.loads(saved)
    assert profile["samples"] == 3 and profile["intervals"] == [g + 30 for g in GAPS]
    assert profile["hash"] == hashlib.sha256(PHRASE.encode()).hexdigest() and PHRASE not in saved
    assert page.evaluate("document.activeElement.id") == "unlock-input"
    page.reload()
    page.wait_for_selector("html[data-ready]")
    assert page.locator("#enroll-input").is_disabled() and page.locator("#unlock-input").is_enabled()
    assert page.locator("#strip li").count() == len(GAPS)


def test_intervals_use_performance_now_and_ignore_repeat(page, open_page, setup):
    """core: Capture inter-keystroke latencies using performance.now() while ignoring event.repeat events."""
    ready(page, open_page, seed=False)
    type_rhythm(page, "#enroll-input", "ab", [150])
    page.evaluate("window.__clock = 1400")
    page.keyboard.down("c")
    page.evaluate("window.__clock = 1450")
    page.keyboard.down("c")  # held key: Playwright sends repeat: true
    page.keyboard.down("c")
    page.keyboard.up("c")
    assert page.locator("#enroll-input").input_value() == "abc"
    texts = gap_texts(page)
    assert len(texts) == 2 and "typed 150 ms" in texts[0] and "typed 250 ms" in texts[1], texts
    assert "Held keys are ignored" in page.locator("#enroll-msg").inner_text()
    source = (ROOT / "01-cadence-lock/js/keys.js").read_text(encoding="utf-8")
    assert "performance.now()" in source and "Date.now" not in source and "e.repeat" in source


def test_paste_blocked_in_both_inputs(page, open_page, setup):
    """core: Block pasting into both enrollment and verification inputs."""
    ready(page, open_page, seed=False)
    enroll(page, [GAPS] * 3)
    for sel, msg in (("#unlock-input", "#unlock-msg"), ("#enroll-input", "#enroll-msg")):
        page.locator(sel).evaluate("el => el.disabled = false")  # the enroll field is locked once enrolled; test it anyway
        blocked = page.locator(sel).evaluate("""el => ['paste', 'drop', 'copy', 'cut'].map(type => {
            const e = new Event(type, { bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; })
            .concat([(() => { const e = new InputEvent('beforeinput', { inputType: 'insertFromPaste', data: 'x', bubbles: true, cancelable: true });
                              el.dispatchEvent(e); return e.defaultPrevented; })()])""")
        assert blocked == [True] * 5, (sel, blocked)
        assert page.locator(sel).input_value() == ""
        assert "Pasting is blocked" in page.locator(msg).inner_text() or "Copying is blocked" in page.locator(msg).inner_text()


def test_backspace_and_clear_keep_timestamps_in_sync(page, open_page, setup):
    """core: Handle Backspace and clearing the input without corrupting the timestamp array or causing off-by-one errors."""
    ready(page, open_page)
    t = type_rhythm(page, "#unlock-input", "caden", [100] * 4)
    page.keyboard.press("Backspace")
    page.keyboard.press("Backspace")
    page.evaluate("t => { window.__clock = t; }", t + 300)
    page.keyboard.down("Shift")
    page.keyboard.press("E")
    page.keyboard.up("Shift")
    assert page.locator("#unlock-input").input_value() == "cadE"
    texts = [x for x in gap_texts(page) if re.search(r"typed \d", x)]
    assert len(texts) == 3 and "typed 500 ms" in texts[2], texts  # 'd' at +200, 'E' at +700: deleted keys leave no gap
    page.keyboard.press("Escape")
    assert page.locator("#unlock-input").input_value() == "" and not [x for x in gap_texts(page) if re.search(r"typed \d", x)]
    type_rhythm(page, "#unlock-input", "cad", [100, 100])
    page.keyboard.press("ArrowLeft")
    page.keyboard.type("x")  # an edit inside the text clears the attempt instead of misaligning the timestamps
    assert page.locator("#unlock-input").input_value() == ""
    assert "field was cleared" in page.locator("#unlock-msg").inner_text()
    type_rhythm(page, "#unlock-input", "cadenX", GAPS)
    page.keyboard.press("Control+a") if setup != "webkit-iphone13" else page.locator("#unlock-input").evaluate("el => el.select()")
    page.keyboard.press("Backspace")
    assert page.locator("#unlock-input").input_value() == ""
    v = attempt(page, GAPS)
    assert v["state"] == "unlocked" and v["score"] == "100%", v


def test_tolerance_slider_changes_strictness(page, open_page, setup):
    """core: Provide a configurable tolerance/threshold slider that updates verification strictness."""
    ready(page, open_page)
    assert page.locator("#tolerance").input_value() == "25"
    v = attempt(page, [g * 1.25 for g in GAPS])
    assert v["state"] == "unlocked" and "75% rhythm match, pass mark 75%" in v["detail"], v
    set_tolerance(page, 20)
    v = verdict(page)
    assert v["state"] == "denied" and "pass mark 80%" in v["detail"] and "Re-scored at 20%" in v["detail"], v
    assert page.locator("#tol-out").inner_text() == "20% · pass mark 80%"
    set_tolerance(page, 40)
    assert verdict(page)["state"] == "unlocked"
    page.reload()
    page.wait_for_selector("html[data-ready]")
    assert page.locator("#tolerance").input_value() == "40"


def test_cadence_bars_show_expected_vs_actual(page, open_page, setup):
    """core: Display a visual cadence comparison (expected vs. actual beat bars) after or during each attempt."""
    ready(page, open_page)
    assert page.locator("#strip li").count() == len(GAPS)
    type_rhythm(page, "#unlock-input", PHRASE[:4], GAPS)  # during the attempt: bars appear as you type
    assert page.locator("#strip li:not([data-state=untyped])").count() == 3
    page.keyboard.press("Escape")
    off = GAPS.copy()
    off[5] = GAPS[5] * 2
    attempt(page, off)
    bars = page.evaluate("""() => [...document.querySelectorAll('#strip li')].map(li => [li.dataset.state,
        li.querySelector('.bar.exp').style.getPropertyValue('--h'), li.querySelector('.bar.act').style.getPropertyValue('--h'),
        li.querySelector('.pair').textContent])""")
    assert [b[0] for b in bars] == ["match"] * 5 + ["miss"] + ["match"] * 5
    assert all(float(b[1]) > 0 and float(b[2]) > 0 for b in bars)
    assert float(bars[5][2]) > float(bars[5][1]) and bars[7][3] == "\u2423l"
    assert page.evaluate("getComputedStyle(document.querySelector('.gap[data-state=miss] .bar.act')).backgroundColor") != \
        page.evaluate("getComputedStyle(document.querySelector('.gap[data-state=match] .bar.act')).backgroundColor")


def test_unlock_denied_feedback_with_percentage(page, open_page, setup):
    """core: Display clear, accessible unlocked/denied feedback with a numeric similarity percentage."""
    ready(page, open_page)
    assert page.locator("output#verdict[aria-live=polite]").count() == 1
    v = attempt(page, GAPS)
    assert v["state"] == "unlocked" and v["title"] == "Unlocked" and v["score"] == "100%"
    v = attempt(page, [g * 1.6 for g in GAPS])
    assert v["state"] == "denied" and v["title"] == "Access denied" and re.search(r"40% rhythm match", v["detail"]), v
    v = attempt(page, GAPS, text="cadence lack")
    assert v["state"] == "denied" and v["score"] == "0%" and "not the enrolled one" in v["detail"]
    colour = page.evaluate("getComputedStyle(document.querySelector('#v-title')).color")
    assert colour != page.evaluate("getComputedStyle(document.querySelector('#v-detail')).color")


def test_responsive_and_keyboard_accessible(page, open_page, setup):
    """core: Ensure the layout is responsive and keyboard-accessible across desktop screen sizes."""
    ready(page, open_page)
    attempt(page, GAPS)
    no_horizontal_overflow(page)
    tap_targets(page)
    seen, wanted = keyboard_reaches_all(page)
    assert seen >= wanted - 1
    page.locator("#unlock-input").focus()
    page.keyboard.press("Shift+Tab")
    page.keyboard.press("Tab")
    assert page.evaluate("document.activeElement.id") == "unlock-input"
    page.locator('input[name=mode][value=normalized]').focus()
    page.keyboard.press("Space")
    assert page.locator('input[name=mode][value=normalized]').is_checked()
    if setup == "chromium-1280":
        boxes = page.evaluate("['.enroll', '.stage'].map(s => document.querySelector(s).getBoundingClientRect().left)")
        assert boxes[1] > boxes[0] + 300  # two columns on desktop


def test_optional_normalized_vs_strict_mode(page, open_page, setup):
    """optional: (Optional) Add a toggle between Normalized Rhythm Mode (relative speed) and Strict Millisecond Mode."""
    ready(page, open_page)
    v = attempt(page, [g * 2 for g in GAPS])  # same rhythm, half the speed
    assert v["state"] == "denied" and v["score"] == "0%"
    page.locator('label.mode:has(input[value=normalized])').click()
    v = verdict(page)
    assert v["state"] == "unlocked" and v["score"] == "100%" and "Re-scored" in v["detail"], v
    v = attempt(page, [g * 1.5 for g in GAPS[:5]] + [g * 3 for g in GAPS[5:]])  # tempo changes mid-phrase: still caught
    assert v["state"] == "denied"
    assert page.locator("#history li").first.locator(".a-meta").inner_text().startswith("Normalized")
    page.reload()
    page.wait_for_selector("html[data-ready]")
    assert page.locator('input[name=mode][value=normalized]').is_checked()


def test_optional_attempt_history_last_five(page, open_page, setup):
    """optional: (Optional) Add an 'Attempt History' log showing the last 5 unlock attempts and their rhythm match scores."""
    ready(page, open_page)
    assert page.locator("#history-empty").is_visible() and page.locator("#clear-history").is_disabled()
    factors = [1.0, 1.1, 1.2, 1.3, 1.4, 1.5]
    for f in factors:
        attempt(page, [g * f for g in GAPS])
    scores = page.locator("#history .a-score").all_inner_texts()
    assert scores == ["50%", "60%", "70%", "80%", "90%"], scores  # newest first, oldest (100%) dropped
    results = page.locator("#history .a-result").all_inner_texts()
    assert results[:2] == ["Access denied", "Access denied"] and results[-1] == "Unlocked"
    page.reload()
    page.wait_for_selector("html[data-ready]")
    assert page.locator("#history li").count() == 5
    page.locator("#clear-history").click()
    assert page.locator("#history li").count() == 0 and page.locator("#history-empty").is_visible()


def test_zero_console_errors_full_flow(page, open_page, setup):
    """core: Validate the HTML, CSS, and JS code with zero console errors."""
    ready(page, open_page, seed=False)
    enroll(page, [GAPS] * 3)
    attempt(page, GAPS)
    page.locator("#forget").click()
    assert page.locator("#forget").inner_text() == "Press again to delete"
    page.locator("#forget").click()
    page.wait_for_function("!document.querySelector('#enroll-input').disabled")
    assert page.evaluate("localStorage.getItem('cadencelock.profile.v1')") is None
    page.evaluate("localStorage.setItem('cadencelock.profile.v1', '{broken'); localStorage.setItem('cadencelock.settings.v1', '{\"tolerance\": 999}')")
    page.reload()
    page.wait_for_selector("html[data-ready]")
    assert page.locator("#enroll-input").is_enabled() and page.locator("#tolerance").input_value() == "60"
    # The scoring maths, called directly: the README's worked example (200 ms enrolled, 300 ms typed).
    r = page.evaluate("""async () => { const { scoreAttempt } = await import('./js/rhythm.js');
        return scoreAttempt([200], [300], { mode: 'strict', tolerance: 25, minGapMs: 60 }); }""")
    assert r["similarity"] == 50 and r["passMark"] == 75 and r["unlocked"] is False and r["gaps"][0]["within"] is False


def test_readme_documents_algorithm_and_screenshot(open_page, setup):
    """core: Document how your similarity algorithm works, include screenshots or a short screen recording in the README, and deploy the live site."""
    readme = (ROOT / "01-cadence-lock/README.md").read_text(encoding="utf-8")
    for needle in ("scoreAttempt", "gapScore", "trackInput", "normalize", "event.repeat", "performance.now()", "50%",
                   "https://aimanmalib.github.io/script-wars-2026/01-cadence-lock/"):
        assert needle in readme, needle
    assert "pending" not in readme.lower()
    images = re.findall(r"!\[[^\]]+\]\(([^)]+)\)", readme)
    assert images and all((ROOT / "01-cadence-lock" / src).is_file() for src in images)
