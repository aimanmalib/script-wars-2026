"""Mission 03: PortalTab (2-Window Edition). One test per user story in docs/brief/03-portal-tab.md."""
import pytest

URL = "03-portal-tab/"
pytestmark = pytest.mark.skip(reason="pending: mission not built yet")


def test_peer_discovery_and_hud(open_page, setup):
    """CP1: Open the same URL in 2 browser windows and automatically discover the peer window via BroadcastChannel."""
    raise NotImplementedError


def test_ball_moves_with_delta_time(open_page, setup):
    """CP1: Render a smoothly animated ball with delta-time-based velocity using requestAnimationFrame."""
    raise NotImplementedError


def test_click_and_flick_launch(open_page, setup):
    """CP1: Allow users to click-and-flick (or launch) the ball with custom direction and speed."""
    raise NotImplementedError


def test_local_to_screen_coordinate_mapping(open_page, setup):
    """CP2: Accurately map local viewport coordinates to shared desktop coordinates, accounting for window chrome offsets."""
    raise NotImplementedError


def test_horizontal_handoff_preserves_velocity_and_y(open_page, setup):
    """CP2: Seamlessly transfer the ball horizontally between Left and Right windows when placed side-by-side, preserving velocity and vertical alignment."""
    raise NotImplementedError


def test_active_portal_edge_glows(open_page, setup):
    """CP2: Highlight the active portal edge visually so users can see which side is connected."""
    raise NotImplementedError


def test_heartbeat_timeout_restores_wall(open_page, setup):
    """CP2: Implement a peer heartbeat mechanism so closing one window reverts the portal edge to a solid wall within 2 seconds."""
    raise NotImplementedError


def test_reset_spawn_ball_button(open_page, setup):
    """core: Include a 'Reset / Spawn Ball' button in case the windows are separated."""
    raise NotImplementedError


def test_optional_vertical_or_multi_window(open_page, setup):
    """optional: (Optional) Support vertical (top/bottom) handoff or 3+ connected windows."""
    raise NotImplementedError


def test_zero_console_errors_and_beforeunload_teardown(open_page, setup):
    """core: Ensure zero console errors and clean teardown on beforeunload."""
    raise NotImplementedError


def test_readme_setup_instructions_and_screenshot(open_page, setup):
    """core: Document setup instructions (opening two side-by-side windows), include screenshots or a short screen recording in the README, and deploy the live site."""
    raise NotImplementedError
