def test_auxiliary_modules_are_restricted(auxiliary_page):
    page = auxiliary_page
    assert page.locator("aside nav a[aria-disabled='true']").count() == 5


def test_technical_modules_and_record_restriction(technical_page):
    page = technical_page
    assert page.locator("aside nav a[aria-disabled='true']").count() == 1
    assert page.locator("aside nav a[data-nav='reportes']").count() == 1
    page.locator("aside nav a[data-nav='revision']").click()
    assert "Solo lectura" in page.locator("#main").inner_text()
