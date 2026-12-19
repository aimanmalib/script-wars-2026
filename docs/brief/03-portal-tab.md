# Brief 03: PortalTab (2-Window Edition)

- Source: https://geekhaven-scriptwars-2026.vercel.app/tasks/portal-tab
- Fetched: 2026-12-19 18:55:35 UTC (rendered page text, copied as published)
- Level: Moderate · Points: 200 (CP1 100, CP2 100)
- Mission folder: `03-portal-tab/` · Tests: `tests/test_03_portal_tab.py`

## User stories → tests

| # | User story (verbatim) | Scope | Test |
|---|---|---|---|
| 1 | Open the same URL in 2 browser windows and automatically discover the peer window via BroadcastChannel. | CP1 | `test_peer_discovery_and_hud` |
| 2 | Render a smoothly animated ball with delta-time-based velocity using requestAnimationFrame. | CP1 | `test_ball_moves_with_delta_time` |
| 3 | Allow users to click-and-flick (or launch) the ball with custom direction and speed. | CP1 | `test_click_and_flick_launch` |
| 4 | Accurately map local viewport coordinates to shared desktop coordinates, accounting for window chrome offsets. | CP2 | `test_local_to_screen_coordinate_mapping` |
| 5 | Seamlessly transfer the ball horizontally between Left and Right windows when placed side-by-side, preserving velocity and vertical alignment. | CP2 | `test_horizontal_handoff_preserves_velocity_and_y` |
| 6 | Highlight the active portal edge visually so users can see which side is connected. | CP2 | `test_active_portal_edge_glows` |
| 7 | Implement a peer heartbeat mechanism so closing one window reverts the portal edge to a solid wall within 2 seconds. | CP2 | `test_heartbeat_timeout_restores_wall` |
| 8 | Include a "Reset / Spawn Ball" button in case the windows are separated. | core | `test_reset_spawn_ball_button` |
| 9 | (Optional) Support vertical (top/bottom) handoff or 3+ connected windows. | optional | `test_optional_vertical_or_multi_window` |
| 10 | Ensure zero console errors and clean teardown on beforeunload. | core | `test_zero_console_errors_and_beforeunload_teardown` |
| 11 | Document setup instructions (opening two side-by-side windows), include screenshots or a short screen recording in the README, and deploy the live site. | core | `test_readme_setup_instructions_and_screenshot` |

## Brief text (verbatim)

```text
TASK_03 — PORTAL_TAB.JS
MODERATE
HTML
CSS
JAVASCRIPT
BROADCASTCHANNEL API
200 POINTS (CHECKPOINT 1: 100 PTS • CHECKPOINT 2: 100 PTS)
PORTALTAB (2-WINDOW EDITION) — CROSS-WINDOW PHYSICS HANDOFF

Code a two-window physics sandbox in Vanilla JavaScript where a moving ball seamlessly travels horizontally between two separate browser windows placed side-by-side on the screen.

Checkpoint 1: 100 PTS — Physics & Peer Discovery
Checkpoint 2: 100 PTS — Horizontal Portal Handoff & Heartbeat
01_GOALS.TXT
Master cross-tab communication using the BroadcastChannel API.
Understand browser viewport vs. desktop coordinate systems (window.screenX, window.screenY, innerWidth, innerHeight).
Practice frame-rate-independent motion using requestAnimationFrame and delta time.
Handle distributed state cleanup using tab heartbeats when a window closes unexpectedly.
02_REQUIREMENTS.TXT

You should create a single-page web application designed to be opened in 2 browser windows placed side-by-side. The application should have the following features:

CHECKPOINT 1 (100 PTS) — PHYSICS & PEER DISCOVERY

A ball rendered on HTML5 Canvas or positioned DOM that bounces off viewport walls, supports click-and-flick launching, and automatically discovers a second open window via BroadcastChannel with a HUD showing connection status.

CHECKPOINT 2 (100 PTS) — HORIZONTAL PORTAL HANDOFF & HEARTBEAT

When the two windows are placed side-by-side (left/right), reaching the shared edge seamlessly transfers the ball to the neighboring window preserving its vertical position, velocity, and angle; active portal edges glow visually, and closing a window triggers a heartbeat timeout (within 1–2 seconds) that reverts the edge to a solid wall.

03_TECHNICAL_DETAILS.MD

For this project, you must use only Vanilla HTML, CSS, and JavaScript. To make both windows aware of their side-by-side positions, broadcast each window's bounding box periodically and on resize.

To translate a local viewport coordinate into shared screen space, here is a basic pattern you can adapt:

TERMINAL · JAVASCRIPT
COPY
const channel = new BroadcastChannel('portaltab-sync');

function getWindowBounds(id) {
  const chromeOffsetY = window.outerHeight - window.innerHeight;
  return {
    id,
    x: window.screenX,
    y: window.screenY + chromeOffsetY,
    width: window.innerWidth,
    height: window.innerHeight,
    timestamp: Date.now()
  };
}

No physics engines (Matter.js, Box2D) or frontend frameworks are allowed. Keep the motion loop smooth and free of memory leaks.

04_TECH_STACK.TXT
HTML5: <canvas> (or semantic container) with a compact HUD displaying Window ID and peer connection status.
CSS3: Full-viewport zero-overflow layout with subtle visual glow indicators along the active left/right portal edge.
JavaScript (ES6+): BroadcastChannel API, requestAnimationFrame, Window geometry APIs, and crypto.randomUUID().
05_README_QUESTIONS.MD
Include screenshots or a short screen recording of what you built in your repository's README.md, and answer the questions below (referencing your actual functions and code):
QUESTION 01

What exact values are you sending over BroadcastChannel when the ball crosses over? If Window B is placed slightly lower than Window A on my screen, show me where you adjust the ball's y position so it lines up.

QUESTION 02

Walk me through the exact frame where the ball hits the portal edge. How do you stop the first window from sending multiple handoff messages and spawning duplicate balls?

USER_STORIES.CHK
0/11 DONE
Open the same URL in 2 browser windows and automatically discover the peer window via BroadcastChannel.
Render a smoothly animated ball with delta-time-based velocity using requestAnimationFrame.
Allow users to click-and-flick (or launch) the ball with custom direction and speed.
Accurately map local viewport coordinates to shared desktop coordinates, accounting for window chrome offsets.
Seamlessly transfer the ball horizontally between Left and Right windows when placed side-by-side, preserving velocity and vertical alignment.
Highlight the active portal edge visually so users can see which side is connected.
Implement a peer heartbeat mechanism so closing one window reverts the portal edge to a solid wall within 2 seconds.
Include a "Reset / Spawn Ball" button in case the windows are separated.
(Optional) Support vertical (top/bottom) handoff or 3+ connected windows.
Ensure zero console errors and clean teardown on beforeunload.
Document setup instructions (opening two side-by-side windows), include screenshots or a short screen recording in the README, and deploy the live site.
```
