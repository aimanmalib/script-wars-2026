"""Hub page (index.html): data rendering, layout and accessibility in every browser setup."""
import json
import struct
from pathlib import Path

from checks import keyboard_reaches_all, no_horizontal_overflow, tap_targets

ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "assets/missions.json").read_text(encoding="utf-8"))
OPEN = [m for m in DATA["missions"] if m["folder"]]


def test_hub_renders_missions_board_and_checkpoints(open_page):
    page = open_page("")
    rows = page.locator("#mission-list > li.mission")
    assert rows.count() == len(DATA["missions"])
    for m, row in zip(DATA["missions"], rows.all()):
        assert m["tier"] in row.inner_text()
    total = sum(m["points"] for m in DATA["missions"])
    assert f"{total:,}" in page.locator("#board-caption").inner_text()
    box = page.locator("#board").bounding_box()
    assert box and box["width"] > 200 and box["height"] > 50
    assert page.locator(".legend li").count() == len(DATA["missions"])
    expected = sum(len(m["checkpoints"]) for m in DATA["missions"])
    assert page.locator("#cp-body tr").count() == max(expected, 1)
    if not expected:
        assert page.locator("#cp-body td.empty").count() == 1
    page.locator("#facts li a").wait_for()  # the test-report fact is read from docs/test-report.json


def test_hub_layout_targets_and_keyboard(open_page, setup):
    page = open_page("")
    assert page.locator("h1").count() == 1
    no_horizontal_overflow(page)
    tap_targets(page)
    if not setup.startswith("webkit"):  # mobile Safari has no Tab navigation for links
        seen, wanted = keyboard_reaches_all(page)
        assert seen >= wanted


def test_hub_fits_320px_wide(open_page, setup):
    if setup != "chromium-360":
        return  # one narrow-phone check is enough; the other setups cover their own widths
    page = open_page("")
    page.set_viewport_size({"width": 320, "height": 700})
    page.wait_for_timeout(300)
    no_horizontal_overflow(page)


def _earned(m):
    cps = m["checkpoints"]
    return sum(c["points"] for c in cps if c["done"]) if cps else 0


def _jpeg_size(path):
    b = path.read_bytes()
    i = 2
    while i < len(b):
        marker, length = b[i + 1], int.from_bytes(b[i + 2:i + 4], "big")
        if marker in (0xC0, 0xC2):
            h, w = struct.unpack(">HH", b[i + 5:i + 9])
            return [w, h]
        i += 2 + length
    raise AssertionError(f"no JPEG frame header in {path}")


def test_hub_data_matches_mission_folders():
    """Every listed mission points at a real folder, screenshot and README, and its story count is the README's."""
    for m in OPEN:
        assert m["title"] and m["summary"]
        folder = ROOT / m["folder"]
        assert (folder / "index.html").is_file()
        assert _jpeg_size(ROOT / m["shot"]) == m["shot_size"]
        readme = (folder / "README.md").read_text(encoding="utf-8")
        table = readme.split("## User stories", 1)[1].split("\n## ", 1)[0]
        rows = [r for r in table.splitlines() if r.startswith("| ") and r.split("|")[1].strip().isdigit()]
        assert m["stories"] == [sum(r.rstrip(" |").endswith("✅") for r in rows), len(rows)], m["folder"]
        assert sum(c["points"] for c in m["checkpoints"]) == m["points"], m["folder"]


def test_hub_links_every_built_mission(open_page):
    page = open_page("")
    total = sum(m["points"] for m in DATA["missions"])
    earned = sum(_earned(m) for m in DATA["missions"])
    assert f"{earned:,} of {total:,}" in page.locator("#board-caption").inner_text()
    rows = page.locator("#mission-list > li.mission")
    for m, row in zip(DATA["missions"], rows.all()):
        if not m["folder"]:
            continue
        assert m["title"] in row.locator("h3").inner_text()
        assert "Opens at kickoff" not in row.inner_text()
        assert f'{m["stories"][0]} of {m["stories"][1]}' in row.locator(".m-stories").inner_text()
        live, code = row.get_by_role("link", name="Live demo"), row.get_by_role("link", name="Code")
        assert live.get_attribute("href") == f'{m["folder"]}/'
        assert code.get_attribute("href") == f'{DATA["repo_url"]}/tree/main/{m["folder"]}'
        assert page.request.get(page.url.split("#")[0] + live.get_attribute("href")).status == 200
        shot = row.locator("img.m-shot")
        shot.scroll_into_view_if_needed()
        page.wait_for_function("img => img.complete && img.naturalWidth > 0", arg=shot.element_handle())
    assert page.locator("#mission-list .is-locked").count() == len(DATA["missions"]) - len(OPEN)
