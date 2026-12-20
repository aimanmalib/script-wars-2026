"""Mission 02: PixelReplay, the history questions from the README (helpers come from test_02_pixel_replay)."""
from test_02_pixel_replay import BLUE, RED, click_cell, colours, pick, ready, saved, stroke, wait_saved


def test_undo_reverts_whole_stroke_and_revisit_keeps_original(page, open_page, setup):
    """Question 1: one drag is one undo step, and a cell crossed twice keeps the colour it had before the stroke."""
    ready(page, open_page)
    pick(page, BLUE)
    click_cell(page, 0)
    pick(page, RED)
    stroke(page, [0, 1, 2, 3, 4, 3, 2, 1, 0])          # back and forth over the same cells
    assert colours(page)[:5] == [RED] * 5
    wait_saved(page, "s.undo.length === 2")
    action = saved(page)["undo"][-1]
    assert [c[0] for c in action["changes"]] == [0, 1, 2, 3, 4] and action["changes"][0] == [0, BLUE, RED]
    page.keyboard.press("Control+z")
    assert colours(page)[:5] == [BLUE, None, None, None, None]
