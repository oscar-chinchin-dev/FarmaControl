from pathlib import Path

import pytest


@pytest.mark.visual
@pytest.mark.parametrize("width,height,name", [(1920, 1080, "desktop"), (1366, 768, "laptop"), (768, 1024, "tablet"), (390, 844, "mobile")])
def test_login_and_dashboard_are_responsive(page, width, height, name):
    page.set_viewport_size({"width": width, "height": height})
    card = page.locator(".login-card")
    box = card.bounding_box()
    assert box["width"] <= 520
    assert box["x"] >= 0
    page.screenshot(path=Path("test-results") / f"login-{name}.png", full_page=True)
    page.get_by_role("button", name="Camila Rojas").click()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    assert page.get_by_label("Resumen del semáforo").is_visible()
    page.screenshot(path=Path("test-results") / f"dashboard-{name}.png", full_page=True)
