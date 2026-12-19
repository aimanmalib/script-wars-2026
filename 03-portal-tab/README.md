# PortalTab (2-Window Edition)

**Live:** https://aimanmalib.github.io/script-wars-2026/03-portal-tab/ · Brief: [docs/brief/03-portal-tab.md](../docs/brief/03-portal-tab.md)

A ball bounces around one browser window. Put a second window of the same page beside it and the shared edge turns
into a glowing portal: the ball flies through into the other window at the same height, speed and angle. Close one
window and its edge is a wall again within about 1.5 seconds.

![Two PortalTab windows side by side on a 1280 px screen, light theme, the ball crossing the glowing shared edge](assets/pair-light.jpg)

| Dark theme, two windows | iPhone 13 (WebKit), dark theme |
|---|---|
| ![Two PortalTab windows in the dark theme, the right window lower than the left, the glow covering only the shared stretch](assets/pair-dark.jpg) | ![PortalTab on an iPhone 13 screen with the HUD at the top](assets/phone-dark.jpg) |

The dot grid in the background is pinned to the screen, not to the window, so when two windows touch the dots line
up across the gap. It is a quick visual check that the coordinate mapping is right.

## Setup: two windows side by side

1. Open the live page (or run it locally, below).
2. Press **Open a window beside**. The page opens a second window of the same size directly to the right of this
   one. If the browser blocks pop-ups, open the same URL in a new window yourself and drag it next to the first.
3. Line the two windows up edge to edge (a gap or overlap of up to 40 px still counts as touching). The HUD in both
   windows switches to "Connected to 1 other window" and the shared edge glows.
4. Drag the ball and let go to throw it through the glowing edge, or click anywhere to launch it toward that point.
   **Reset / Spawn Ball** clears the ball in every window and starts a new one in this window.

Keyboard: focus the play field with <kbd>Tab</kbd>, then the arrow keys push the ball, <kbd>Space</kbd> launches it
in a random direction and <kbd>R</kbd> spawns a new ball.

**One screen only (phones, tablets, tests).** Add `?at=x,y` to pin the window's position on a virtual screen, for
example `…/03-portal-tab/?at=0,0` in one tab and `…/03-portal-tab/?at=1280,0` in another (use your window's width
for 1280). The tests use this, because a test browser cannot move its windows.

## User stories → tests

Every row is a test in [tests/test_03_portal_tab.py](../tests/test_03_portal_tab.py), run in Chromium at 1280, 768
and 360 px and in WebKit with the iPhone 13 profile. Each test opens two (or three) real windows that talk over
BroadcastChannel. Any console error or warning fails the test.

| # | User story | Scope | Test | Status |
|---|---|---|---|---|
| 1 | Open the same URL in 2 windows and discover the peer via BroadcastChannel | CP1 | `test_peer_discovery_and_hud` | ✅ |
| 2 | Smoothly animated ball with delta-time velocity on requestAnimationFrame | CP1 | `test_ball_moves_with_delta_time` | ✅ |
| 3 | Click-and-flick (or launch) the ball with your own direction and speed | CP1 | `test_click_and_flick_launch` | ✅ |
| 4 | Map local viewport coordinates to shared desktop coordinates, with window chrome offsets | CP2 | `test_local_to_screen_coordinate_mapping` | ✅ |
| 5 | Move the ball between Left and Right windows keeping velocity and vertical alignment | CP2 | `test_horizontal_handoff_preserves_velocity_and_y` | ✅ |
| 6 | The active portal edge glows so you can see which side is connected | CP2 | `test_active_portal_edge_glows` | ✅ |
| 7 | Heartbeat: closing a window turns its edge back into a wall within 2 seconds | CP2 | `test_heartbeat_timeout_restores_wall` | ✅ |
| 8 | A "Reset / Spawn Ball" button for when the windows are separated | core | `test_reset_spawn_ball_button` | ✅ |
| 9 | Optional: vertical (top/bottom) handoff and 3+ connected windows (both built) | optional | `test_optional_vertical_or_multi_window` | ✅ |
| 10 | Zero console errors and a clean teardown on beforeunload | core | `test_zero_console_errors_and_beforeunload_teardown` | ✅ |
| 11 | README with setup steps and screenshots, and the site is live | core | `test_readme_setup_instructions_and_screenshot` | ✅ |

## Run it locally

From the repository folder run `python3 -m http.server 8000`, then open `http://localhost:8000/03-portal-tab/` in
two windows. ES modules do not load from `file://`; opened from disk the page says so instead of failing silently.

## How it works

Small modules in [`js/`](js/), each with one job: `config.js` (every number: heartbeat, timeout, ball size, speeds),
`geometry.js` (window bounds, local ↔ screen, which edges touch), `peers.js` (BroadcastChannel and heartbeat),
`physics.js` (delta-time motion and walls), `handoff.js` (sending a ball exactly once), `input.js` (flick and launch)
and `render.js` (canvas). [`app.js`](app.js) wires them together and owns the HUD.

- **Bounds.** `windowBounds(window)` in `js/geometry.js` returns the viewport's box on the screen: `screenX` plus
  half the side border, and `screenY + (outerHeight − innerHeight)`, the brief's chrome offset for the tab strip and
  address bar. Each window broadcasts it every 300 ms (`beatMs`) and at once on resize; the main loop re-reads it
  every 15 frames because moving a window fires no event.
- **Edges.** `edgeLinks(self, peers)` finds, for each side, the peers whose facing edge is within 40 px and the
  stretch of edge the two windows share, in local coordinates. Only that stretch is a portal; the rest of the edge
  is still a wall, and the glow is drawn over exactly that stretch.
- **Motion.** `stepBall(ball, dtMs, …)` in `js/physics.js` moves the ball by `velocity × dt` in px per second, split
  into 8 ms substeps so a fast ball cannot skip a wall. A frame longer than 100 ms (a background tab) is cut to
  100 ms. One 96 ms frame, four 24 ms frames and 96 frames of 1 ms land on the same point, which the test checks.
- **Heartbeat.** `createPeers()` in `js/peers.js` stores when each peer was last heard. On every beat, `prune()`
  removes any peer silent for more than 1,200 ms (`peerTimeoutMs`), so a hung or crashed window frees its edge
  within 1.5 s at worst. A window that closes normally sends `bye` first and the edge turns to a wall at once.
- **Teardown.** On `beforeunload` (and `pagehide`), `teardown()` in `app.js` cancels the animation frame, sends
  `bye`, closes the channel, clears the heartbeat timer and removes every listener. If this window held the ball,
  the `bye` names one peer (`adopt`) to spawn it, so closing a window does not lose the ball.

### Question 1: what is sent when the ball crosses, and where is y adjusted when Window B sits lower?

`handoff.leave(ball, side, peer)` in [`js/handoff.js`](js/handoff.js) posts one message:

```js
{ t: "handoff", from, to: peer, side: "right", id, hop, sx, sy, over, vx, vy }
```

`sx, sy` are the ball's centre in **screen** coordinates (`localToScreen(bounds, ball.x, ball.y)`), `over` is how
far the centre has passed the edge, `vx, vy` the velocity in px/s (so the angle travels with it), and `id` + `hop`
identify this one crossing. `to` addresses a single window, so a third window ignores it.

The y adjustment is in `receive(msg)` in the same file: `y = msg.sy − bounds.y`. The receiver subtracts its own
screen y, so if Window B's viewport starts 30 px lower than A's, a ball that left A at local y 300 enters B at local
y 270, which is the same height on the screen. Along the crossing axis it uses `over` instead (`x = msg.over` when
entering on the left), so a small gap between the windows does not make the ball jump.
`test_horizontal_handoff_preserves_velocity_and_y` places B 30 px lower and checks that the ball's screen position
lies on the same straight line before and after the crossing.

### Question 2: the frame the ball hits the portal edge, and why it is never sent twice

In `tick()` in `app.js`, `stepBall()` returns `{ side, peer }` in the substep where the centre crosses the edge
(while only part of the ball is past the edge, a portal stretch does not bounce it). In that same frame `tick()`
removes the ball from `balls` and calls `handoff.leave()`, which keeps the ball only as a ghost in `outgoing`: it is
drawn sliding out of the window but has no physics, so no later frame can detect the crossing again or send a second
message.

On the other side, `receive()` keeps the last 64 `id:hop` keys in `seen` and drops any message it has already
handled, then answers with an `ack`. The ball arrives with `hop + 1`, so its next crossing has a new key. If no `ack`
comes back within 800 ms (`ackTimeoutMs`, the peer closed mid-flight), `tick()` in `handoff.js` brings the ball back
into the sender as a bounce, so a ball is never lost and never doubled. The tests count the balls in every window
after each crossing.

## Design decisions

- The page is the play field: a full-viewport canvas with no scrollbars, and one flat HUD panel in the corner (solid
  background, no blur). The accent orange marks only what moves or connects: the ball, its trail and live portals.
- Walls are thin grey lines; a portal is a thicker glowing bar that breathes slowly. With `prefers-reduced-motion`
  the glow stays still and the ball has no trail; the ball still moves, since motion is the point of the page.
- Status changes (a window joins or leaves, the ball arrives) are announced through a polite live region.
- `window.portalTab` exposes a read-only `snapshot()` plus `launch()` and `place()`; the tests use it to read state
  without depending on pixels.

## Assumptions

- "Side-by-side" allows a gap or overlap of up to 40 px (`edgeTolerance`), since nobody can line up two windows to
  the pixel.
- One ball is the normal state. A window that opens and hears of a ball elsewhere does not spawn its own; Reset
  clears every window and spawns one ball here.
- Browsers report a window's frame size differently; the brief's `outerHeight − innerHeight` is used for the top
  offset. Where windows cannot be placed side by side, `?at=x,y` sets the position by hand.

## Known limits

- Mobile browsers show one tab at a time, so on a phone the page works as a single-window sandbox unless you use
  `?at=` in two tabs and switch between them.
- Background tabs slow `requestAnimationFrame` down; the ball in a hidden window waits until it is visible again.
