"""Mission 02: PixelReplay. One test per user story in docs/brief/02-pixel-replay.md."""
import pytest

URL = "02-pixel-replay/"
pytestmark = pytest.mark.skip(reason="pending: mission not built yet")


def test_grid_16x16_uses_event_delegation(open_page, setup):
    """core: Render a 16×16 interactive pixel grid using CSS Grid and Vanilla JS event delegation."""
    raise NotImplementedError


def test_click_and_drag_paint_stops_outside_grid(open_page, setup):
    """core: Support both click and click-and-drag painting smoothly, stopping cleanly if the pointer is released outside the grid."""
    raise NotImplementedError


def test_palette_color_picker_and_eraser(open_page, setup):
    """core: Provide a color palette, custom <input type='color'> picker, and an Eraser tool."""
    raise NotImplementedError


def test_undo_redo_buttons_and_shortcuts(open_page, setup):
    """core: Implement working Undo and Redo buttons (plus Ctrl+Z / Ctrl+Y shortcuts)."""
    raise NotImplementedError


def test_new_edit_clears_redo_stack(open_page, setup):
    """core: Clear the Redo stack automatically whenever the user paints a new pixel after undoing."""
    raise NotImplementedError


def test_replay_animates_from_blank_grid(open_page, setup):
    """core: Record every paint action in order and implement a 'Replay' button that animates the artwork from a blank grid."""
    raise NotImplementedError


def test_replay_speeds_and_edit_lock(open_page, setup):
    """core: Support at least 2 replay speeds (1x and 2x or 4x) and prevent editing while replay is active."""
    raise NotImplementedError


def test_persist_artwork_and_clear_board(open_page, setup):
    """core: Persist the current artwork in localStorage across page reloads and include a 'Clear Board' button."""
    raise NotImplementedError


def test_optional_flood_fill_or_png_export(open_page, setup):
    """optional: (Optional) Add a Paint Bucket (Flood Fill) tool or Export to PNG button."""
    raise NotImplementedError


def test_zero_console_errors_full_flow(open_page, setup):
    """core: Validate the HTML, CSS, and JS code with zero console errors."""
    raise NotImplementedError


def test_readme_documents_history_and_replay(open_page, setup):
    """core: Document your Undo/Redo and Replay data structure, include screenshots or a short screen recording in the README, and deploy the live site."""
    raise NotImplementedError
