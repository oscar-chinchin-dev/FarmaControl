import json
from pathlib import Path

import pytest


@pytest.mark.visual
@pytest.mark.parametrize("width,height,name", [(768, 1024, "tablet"), (390, 844, "mobile")])
def test_f_resp_01_diagnostic(page, width, height, name):
    page.set_viewport_size({"width": width, "height": height})
    page.get_by_role("button", name="Camila Rojas").click()
    details = page.evaluate("""() => ({
      viewport: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      overflowing: [...document.querySelectorAll('*')]
        .map(el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return {tag: el.tagName, className: el.className, width: r.width, right: r.right, minWidth: s.minWidth, overflowX: s.overflowX, display: s.display}; })
        .filter(item => item.right > window.innerWidth + 1)
    })""")
    Path("test-results").joinpath(f"04-post-f-resp-01-{name}.json").write_text(json.dumps(details, indent=2), encoding="utf-8")
    assert details["documentWidth"] <= details["viewport"]
