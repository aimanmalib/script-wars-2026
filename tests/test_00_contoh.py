"""Toolkit sample (tools/contoh/): proves the harness end to end before the event. Not mission code."""
from checks import keyboard_reaches_all, no_horizontal_overflow, tap_targets

URL = "tools/contoh/"


def test_sample_empty_state_and_validation(open_page, setup):
    page = open_page(URL)
    assert page.locator("#empty").is_visible()
    assert page.locator("#list li").count() == 0
    no_horizontal_overflow(page)
    tap_targets(page)
    page.get_by_role("button", name="Add item").click()
    assert page.locator("#item-error").inner_text() == "Type an item name before adding it."
    assert page.locator("#item").get_attribute("aria-invalid") == "true"
    if not setup.startswith("webkit"):
        seen, wanted = keyboard_reaches_all(page)
        assert seen >= wanted


def test_sample_add_persist_and_duplicate(open_page):
    page = open_page(URL)
    page.get_by_label("Item", exact=True).fill("<b>Tent</b>")
    page.keyboard.press("Enter")
    assert page.locator("#list li").count() == 1
    assert page.locator("#list li b").count() == 0, "user text must never become HTML"
    page.reload(wait_until="networkidle")
    assert page.locator("#list li").inner_text().strip() == "<b>Tent</b>"
    page.get_by_label("Item", exact=True).fill("<B>tent</B>")
    page.get_by_role("button", name="Add item").click()
    assert "already on the list" in page.locator("#item-error").inner_text()
