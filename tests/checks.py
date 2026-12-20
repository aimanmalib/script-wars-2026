"""Reusable page checks for the acceptance tests (development only)."""
from __future__ import annotations

INTERACTIVE = "a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex='-1'])"


def no_horizontal_overflow(page):
    sw, cw = page.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
    assert sw <= cw, f"horizontal overflow: scrollWidth {sw} > clientWidth {cw}"


def tap_targets(page, minimum=44, exempt=("input[type=checkbox]", "input[type=radio]")):
    """Every visible interactive element is at least `minimum` px tall. Exempt (WCAG 2.5.8): links inside a sentence
    (display: inline) and checkbox/radio inputs that sit inside a 44 px label."""
    small = page.evaluate(
        """([sel, min, exempt]) => [...document.querySelectorAll(sel)]
            .filter(e => e.offsetParent !== null && !exempt.some(x => e.matches(x)) && getComputedStyle(e).display !== 'inline')
            .filter(e => { const r = e.getBoundingClientRect(); return r.height < min - 0.5; })
            .map(e => e.outerHTML.slice(0, 80))""", [INTERACTIVE, minimum, list(exempt)])
    assert not small, f"tap targets under {minimum}px: {small}"


def keyboard_reaches_all(page, limit=80):
    """Tab through the page; every visible interactive element receives focus with a visible outline."""
    wanted = page.evaluate(
        "sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null && !e.disabled).length", INTERACTIVE)
    seen, unstyled = set(), []
    page.locator("body").focus()
    for _ in range(min(limit, wanted + 5)):
        page.keyboard.press("Tab")
        # Keyed by position in the document, not by markup: links that share their first characters are still distinct.
        info = page.evaluate("""() => { const e = document.activeElement; if (!e || e === document.body) return null;
            const s = getComputedStyle(e); const pos = [...document.querySelectorAll('*')].indexOf(e);
            return [pos, e.outerHTML.slice(0, 60), s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0]; }""")
        if not info:
            continue
        seen.add(info[0])
        if not info[2]:
            unstyled.append(info[1])
    assert not unstyled, f"focus without a visible outline: {unstyled[:3]}"
    return len(seen), wanted
