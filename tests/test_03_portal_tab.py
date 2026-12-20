"""Mission 03: PortalTab (2-Window Edition). One test per user story in docs/brief/03-portal-tab.md.

Two windows of one browser context share a BroadcastChannel. Test windows cannot be moved on the desktop, so each
opens with ?at=x,y, which pins its viewport's screen position (the app documents this for single-screen devices).
"""
import re
import time
from pathlib import Path

from checks import keyboard_reaches_all, no_horizontal_overflow, tap_targets

URL = "03-portal-tab/"
ROOT = Path(__file__).resolve().parent.parent
SNAP = "window.portalTab.snapshot()"


def open_at(page, base_url, x, y):
    page.goto(f"{base_url}{URL}?at={x},{y}", wait_until="networkidle")
    page.wait_for_selector("html[data-ready]", timeout=20000)
    return page


def extra_window(page, base_url, console, x, y):
    other = page.context.new_page()
    console.attach(other)
    return open_at(other, base_url, x, y)


def size(page):
    return page.evaluate("[innerWidth, innerHeight]")


def balls(page):
    return page.evaluate(f"{SNAP}.balls")


def wait_ball(page, timeout=10000):
    page.wait_for_function(f"{SNAP}.balls.length === 1", timeout=timeout)


def catch_ball(page, timeout=10000):
    """Waits until this window holds the ball and stops it in the same call, so it cannot wander off first."""
    page.wait_for_function("""() => { const s = portalTab.snapshot(); if (s.balls.length !== 1) return false;
        portalTab.launch(0, 0); return true; }""", timeout=timeout)
    return balls(page)[0]


def pair(page, base_url, console, dy=0):
    """Window A at (0, 0) and window B touching its right edge, `dy` px lower. Waits until both see each other."""
    a = open_at(page, base_url, 0, 0)
    catch_ball(a)
    w, _ = size(a)
    b = extra_window(page, base_url, console, w, dy)
    for p in (a, b):
        p.wait_for_function("document.querySelector('#status').dataset.peers === '1'", timeout=10000)
    return a, b, w


def edge(page, side):
    return page.evaluate("""s => { const e = document.querySelector(`.edge[data-side="${s}"]`); const r = e.getBoundingClientRect();
        return { state: e.dataset.state, shadow: getComputedStyle(e).boxShadow, top: r.top, height: r.height, width: r.width }; }""", side)


def test_peer_discovery_and_hud(page, base_url, console, setup):
    """CP1: Open the same URL in 2 browser windows and automatically discover the peer window via BroadcastChannel."""
    a = open_at(page, base_url, 0, 0)
    assert a.locator("#status").get_attribute("data-peers") == "0"
    assert a.locator("#status-text").inner_text().startswith("Alone.")
    w, _ = size(a)
    b = extra_window(page, base_url, console, w, 0)
    for p in (a, b):
        p.wait_for_function("document.querySelector('#status').dataset.peers === '1'", timeout=10000)
        assert p.locator("#status-text").inner_text().startswith("Connected to 1 other window")
        assert p.locator("#win-id").inner_text() == p.evaluate("portalTab.id.slice(0, 8)")
    assert a.evaluate("portalTab.id") != b.evaluate("portalTab.id")
    assert a.locator("#edges").inner_text() == "Right" and b.locator("#edges").inner_text() == "Left"
    assert a.locator("#status").get_attribute("aria-live") == "polite"
    no_horizontal_overflow(a)
    tap_targets(a)
    reached, wanted = keyboard_reaches_all(a)
    assert reached >= wanted


def test_ball_moves_with_delta_time(open_page, setup):
    """CP1: Render a smoothly animated ball with delta-time-based velocity using requestAnimationFrame."""
    page = open_page(URL)
    page.wait_for_selector("html[data-ready]")
    # Pure step: one 96 ms frame, four 24 ms frames and 96 frames of 1 ms land on the same point.
    pts = page.evaluate("""async () => { const { makeBall, stepBall } = await import('./js/physics.js');
        const none = { left: [], right: [], top: [], bottom: [] };
        return [[96], [24, 24, 24, 24], Array(96).fill(1)].map(frames => {
            const b = makeBall(500, 500, 300, -150); frames.forEach(f => stepBall(b, f, 5000, 5000, none)); return [b.x, b.y]; }); }""")
    for x, y in pts:
        assert abs(x - 528.8) < 1e-6 and abs(y - 485.6) < 1e-6, pts
    # Live: the ball covers speed × elapsed time, measured against performance.now().
    wait_ball(page)
    w, h = size(page)
    page.evaluate(f"portalTab.place({w / 2 - 60}, {h - 120}); portalTab.launch(200, 0)")
    # The app cuts a frame longer than CONFIG.maxFrameMs (a starved or background tab), so the expected distance sums
    # each frame's time with the same cut. On an idle machine that is exactly speed x elapsed time.
    moved = page.evaluate("""async () => { const { CONFIG } = await import('./js/config.js');
        return new Promise(done => { const s0 = portalTab.snapshot().balls[0]; const t0 = performance.now();
        let prev = t0, secs = 0;
        const tick = (now) => { secs += Math.min(now - prev, CONFIG.maxFrameMs) / 1000; prev = now;
            if (now - t0 < 500) return requestAnimationFrame(tick);
            const s1 = portalTab.snapshot().balls[0]; done([s1.x - s0.x, secs, s1.y - s0.y, CONFIG.maxFrameMs]); };
        requestAnimationFrame(tick); }); }""")
    dx, secs, dy, cap = moved
    assert abs(dx - 200 * secs) < 200 * cap / 1000 + 6, moved  # within one (capped) frame of the exact distance
    assert abs(dy) < 0.5


def test_click_and_flick_launch(open_page, setup):
    """CP1: Allow users to click-and-flick (or launch) the ball with custom direction and speed."""
    page = open_page(URL)
    page.wait_for_selector("html[data-ready]")
    wait_ball(page)
    w, h = size(page)
    x, y = w / 2, h - 140
    page.evaluate(f"portalTab.place({x}, {y}); portalTab.launch(0, 0)")
    # Flick: grab the ball, drag right and down at a steady pace, let go. Pointer events are sent in the page so the
    # pace is exact even when the test machine is busy.
    # The events are paced by a short spin on performance.now(), not by timers: a starved machine holds timers back past
    # CONFIG.flickWindowMs, which reads as "stopped, then let go" (no throw). A flick the OS still interrupted is retried.
    window_ms = page.evaluate("import('./js/config.js').then(m => m.CONFIG.flickWindowMs)")
    for _ in range(8):
        page.evaluate(f"portalTab.place({x}, {y}); portalTab.launch(0, 0)")
        b, gap = page.evaluate("""([x, y]) => new Promise(done => { const c = document.querySelector('#stage');
            const fire = (type, px, py) => c.dispatchEvent(new PointerEvent(type, { clientX: px, clientY: py, pointerId: 7, bubbles: true }));
            let last = performance.now(), gap = 0; const mark = () => { const n = performance.now(); gap = Math.max(gap, n - last); last = n; };
            const wait = (ms) => { const until = performance.now() + ms; while (performance.now() < until); };
            fire('pointerdown', x, y);
            for (let i = 1; i <= 6; i++) { wait(16); mark(); fire('pointermove', x + i * 12, y + i * 6); }
            wait(16); mark(); fire('pointerup', x + 72, y + 36); done([portalTab.snapshot().balls[0], gap]); })""", [x, y])
        if gap < window_ms - 10:
            break
    assert gap < window_ms - 10, f"no steady flick in 8 tries (largest gap {gap:.0f} ms)"
    assert b["vx"] > 100 and b["vy"] > 40 and 1.4 < b["vx"] / b["vy"] < 2.8, b
    # Launch: click (or tap) empty space and the ball heads for that point.
    page.evaluate(f"portalTab.place({x}, {y}); portalTab.launch(0, 0)")
    if "webkit" in setup:
        page.touchscreen.tap(x - 120, y)
    else:
        page.mouse.click(x - 120, y)
    b = balls(page)[0]
    assert b["vx"] < -150 and abs(b["vy"]) < 1, b


def test_local_to_screen_coordinate_mapping(open_page, setup):
    """CP2: Accurately map local viewport coordinates to shared desktop coordinates, accounting for window chrome offsets."""
    page = open_page(URL + "?at=300,200")
    page.wait_for_selector("html[data-ready]")
    got = page.evaluate("""async () => { const g = await import('./js/geometry.js');
        const win = { screenX: 100, screenY: 40, outerWidth: 1016, innerWidth: 1000, outerHeight: 900, innerHeight: 800 };
        const b = g.windowBounds(win);
        const s = g.localToScreen(b, 10, 20), back = g.screenToLocal(b, s.x, s.y);
        const lower = { x: 1108, y: 170, width: 900, height: 800 };
        return { b, s, back, links: g.edgeLinks(b, new Map([['B', lower]])), at: g.parseAt('?at=12,-34'), bad: g.parseAt('?at=x') }; }""")
    assert got["b"] == {"x": 108, "y": 140, "width": 1000, "height": 800}  # 100 px of browser frame above the page
    assert got["s"] == {"x": 118, "y": 160} and got["back"] == {"x": 10, "y": 20}
    assert got["links"]["right"] == [{"id": "B", "from": 30, "to": 800}] and not got["links"]["left"]
    assert got["at"] == [12, -34] and got["bad"] is None
    assert page.evaluate(f"{SNAP}.bounds") == {"x": 300, "y": 200, "width": size(page)[0], "height": size(page)[1]}


def test_horizontal_handoff_preserves_velocity_and_y(page, base_url, console, setup):
    """CP2: Seamlessly transfer the ball horizontally between Left and Right windows when placed side-by-side, preserving velocity and vertical alignment."""
    a, b, w = pair(page, base_url, console, dy=30)
    hop = catch_ball(a)["hop"]
    assert balls(b) == []
    _, h = size(a)
    y0 = h - 160
    a.evaluate(f"portalTab.place({w - 70}, {y0}); portalTab.launch(600, 90)")
    wait_ball(b)
    got = balls(b)[0]
    assert balls(a) == []
    assert got["vx"] == 600 and got["vy"] == 90 and got["hop"] == hop + 1
    # On the shared screen the path is one straight line: screen y = y0 + (screen x − start x) × 90 / 600.
    sx, sy = w + got["x"], 30 + got["y"]
    assert abs(sy - (y0 + (sx - (w - 70)) * 0.15)) < 2, (got, sx, sy)
    a.wait_for_timeout(250)
    assert len(balls(a)) + len(balls(b)) == 1  # one ball, never a duplicate
    # And back again, from right to left.
    b.evaluate(f"portalTab.place(60, {y0 - 30}); portalTab.launch(-500, 0)")
    wait_ball(a)
    back = balls(a)[0]
    assert back["vx"] == -500 and abs(back["y"] - y0) < 1 and balls(b) == []


def test_active_portal_edge_glows(page, base_url, console, setup):
    """CP2: Highlight the active portal edge visually so users can see which side is connected."""
    a = open_at(page, base_url, 0, 0)
    catch_ball(a)  # hold the ball still so it is in A when the wall test below runs
    assert all(edge(a, s)["state"] == "wall" for s in ("left", "right", "top", "bottom"))
    w, h = size(a)
    b = extra_window(page, base_url, console, w, 200)
    a.wait_for_function("document.querySelector('.edge[data-side=right]').dataset.state === 'portal'", timeout=10000)
    right = edge(a, "right")
    assert right["shadow"] != "none" and right["width"] >= 6
    # The glow covers only the stretch the two windows share: from 200 px down to the bottom.
    assert abs(right["top"] - 200) < 1 and abs(right["height"] - (h - 200)) < 1
    assert all(edge(a, s)["state"] == "wall" and edge(a, s)["shadow"] == "none" for s in ("left", "top", "bottom"))
    b.wait_for_function("document.querySelector('.edge[data-side=left]').dataset.state === 'portal'", timeout=10000)
    assert abs(edge(b, "left")["height"] - (h - 200)) < 1
    # A ball that hits the right edge ABOVE the shared stretch bounces off it as a wall.
    a.evaluate(f"portalTab.place({w - 60}, 100); portalTab.launch(500, 0)")
    a.wait_for_function(f"{SNAP}.balls[0].vx < 0", timeout=2000)
    assert balls(b) == []


def test_heartbeat_timeout_restores_wall(page, base_url, console, setup):
    """CP2: Implement a peer heartbeat mechanism so closing one window reverts the portal edge to a solid wall within 2 seconds."""
    a, b, _ = pair(page, base_url, console)
    a.wait_for_function("document.querySelector('.edge[data-side=right]').dataset.state === 'portal'")
    # Window B hangs: it stops sending anything, so no goodbye ever arrives. Only the heartbeat can notice.
    b.evaluate("BroadcastChannel.prototype.postMessage = function () {}")
    t0 = time.monotonic()
    a.wait_for_function("document.querySelector('.edge[data-side=right]').dataset.state === 'wall'", timeout=2000)
    assert time.monotonic() - t0 < 2.0
    assert a.locator("#status").get_attribute("data-peers") == "0"
    assert edge(a, "right")["shadow"] == "none"


def test_reset_spawn_ball_button(page, base_url, console, setup):
    """core: Include a 'Reset / Spawn Ball' button in case the windows are separated."""
    a, b, _ = pair(page, base_url, console)
    wait_ball(a)
    btn = b.get_by_role("button", name="Reset / Spawn Ball")
    assert btn.is_visible()
    t0 = b.evaluate("performance.now()")
    btn.click()
    got, t1 = b.evaluate("""() => new Promise(done => { const look = () => { const s = portalTab.snapshot();
        if (s.balls.length !== 1) return requestAnimationFrame(look);
        portalTab.launch(0, 0); done([portalTab.snapshot().balls[0], performance.now()]); }; look(); })""")
    a.wait_for_function(f"{SNAP}.balls.length === 0", timeout=10000)  # the reset clears every window
    w, h = size(b)
    speed = b.evaluate("import('./js/config.js').then(m => m.CONFIG.spawnSpeed)")
    # spawned at the centre: it can only have drifted as far as it could fly between the click and the first look
    drift = ((got["x"] - w / 2) ** 2 + (got["y"] - h / 2) ** 2) ** 0.5
    assert drift <= 40 + speed * (t1 - t0) / 1000, (got, w, h, t1 - t0)
    assert b.locator("#ball-where").inner_text() == "Here"
    a.wait_for_function("document.querySelector('#ball-where').textContent === 'In another window'", timeout=10000)
    a.locator("#stage").focus()
    a.keyboard.press("r")  # same action from the keyboard
    wait_ball(a)
    b.wait_for_function(f"{SNAP}.balls.length === 0", timeout=10000)


def test_optional_vertical_or_multi_window(page, base_url, console, setup):
    """optional: (Optional) Support vertical (top/bottom) handoff or 3+ connected windows."""
    a = open_at(page, base_url, 0, 0)
    catch_ball(a)
    w, h = size(a)
    b = extra_window(page, base_url, console, w, 0)
    c = extra_window(page, base_url, console, 0, h)
    a.wait_for_function("document.querySelector('#status').dataset.peers === '2'", timeout=10000)
    assert a.locator("#status-text").inner_text().startswith("Connected to 2 other windows")
    a.wait_for_function("document.querySelector('#edges').textContent === 'Right, Bottom'", timeout=10000)
    assert c.locator("#edges").inner_text() == "Top"
    catch_ball(a)
    a.evaluate(f"portalTab.place({w / 2}, {h - 60}); portalTab.launch(40, 500)")
    wait_ball(c)
    got = balls(c)[0]
    assert got["vx"] == 40 and got["vy"] == 500 and got["y"] < 150 and balls(a) == [] and balls(b) == []


def test_zero_console_errors_and_beforeunload_teardown(page, base_url, console, setup):
    """core: Ensure zero console errors and clean teardown on beforeunload."""
    a, b, _ = pair(page, base_url, console)
    b.get_by_role("button", name="Reset / Spawn Ball").click()
    wait_ball(b)
    a.wait_for_function(f"{SNAP}.balls.length === 0")
    b.evaluate("window.dispatchEvent(new Event('beforeunload'))")
    snap = b.evaluate(SNAP)
    assert snap["running"] is False and snap["balls"] == [] and b.evaluate("'stopped' in document.documentElement.dataset")
    # The goodbye arrives at once (no heartbeat wait), and the ball that was in B is adopted by A.
    a.wait_for_function("document.querySelector('.edge[data-side=right]').dataset.state === 'wall'", timeout=600)
    wait_ball(a, timeout=600)
    # A second teardown (pagehide after beforeunload) does nothing and throws nothing.
    b.evaluate("window.dispatchEvent(new Event('pagehide'))")
    b.close()
    a.wait_for_timeout(400)
    assert a.locator("#status").get_attribute("data-peers") == "0"


def test_readme_setup_instructions_and_screenshot(open_page, setup):
    """core: Document setup instructions (opening two side-by-side windows), include screenshots or a short screen recording in the README, and deploy the live site."""
    readme = (ROOT / "03-portal-tab/README.md").read_text(encoding="utf-8")
    for needle in ("side by side", "Open a window beside", "?at=", "windowBounds", "handoff.leave", "receive",
                   "seen", "ack", "https://aimanmalib.github.io/script-wars-2026/03-portal-tab/"):
        assert needle in readme, needle
    images = re.findall(r"!\[[^\]]+\]\(([^)]+)\)", readme)
    assert images and all((ROOT / "03-portal-tab" / src).is_file() for src in images)
