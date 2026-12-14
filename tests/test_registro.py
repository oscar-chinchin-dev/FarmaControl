import re


def open_register(page):
    page.get_by_role("link", name=re.compile("Registrar medicamento")).click()
    page.locator("#f-barcode").wait_for()


def fill_record(page, code="000012340001", lot="E2E-LOT-1", expiry="2027-01-15", quantity="3"):
    page.locator("#f-barcode").fill(code)
    page.locator("#f-desc").fill("Medicamento E2E")
    page.locator("#f-lot").fill(lot)
    page.locator("#f-exp").fill(expiry)
    page.locator("#f-qty").fill(quantity)


def test_record_required_fields_and_invalid_quantities(auxiliary_page):
    page = auxiliary_page
    open_register(page)
    page.get_by_role("button", name="Registrar medicamento").click()
    assert "Ingrese" in page.locator("#rec-form").inner_text()
    fill_record(page, quantity="0")
    page.get_by_role("button", name="Registrar medicamento").click()
    assert "entero mayor que cero" in page.locator("#rec-form").inner_text()
    page.locator("#f-qty").fill("1.5")
    page.get_by_role("button", name="Registrar medicamento").click()
    assert "entero mayor que cero" in page.locator("#rec-form").inner_text()


def test_catalog_scan_initial_zeros_and_duplicate_confirmation(auxiliary_page):
    page = auxiliary_page
    open_register(page)
    page.locator("#f-barcode").fill("7801234500011")
    page.locator("#f-barcode").press("Enter")
    assert page.locator("#f-desc").input_value()
    fill_record(page, code="000012340001", lot="E2E-DUP", expiry="2027-01-15", quantity="3")
    page.get_by_role("button", name="Registrar medicamento").click()
    assert page.evaluate("window.FC.state().records.some(r => r.barcode === '000012340001')")
    fill_record(page, code="000012340001", lot="E2E-DUP", expiry="2027-01-15", quantity="3")
    page.get_by_role("button", name="Registrar medicamento").click()
    assert page.get_by_role("button", name="Registrar de todas formas").is_visible()
    page.get_by_role("button", name="Registrar de todas formas").click()
    assert page.evaluate("window.FC.state().records.filter(r => r.barcode === '000012340001').length") == 2


def test_expired_and_outside_horizon_warnings(auxiliary_page):
    page = auxiliary_page
    open_register(page)
    fill_record(page, code="E2E-EXPIRED", lot="EX-1", expiry="2026-12-01")
    page.get_by_role("button", name="Registrar medicamento").click()
    assert "vencido" in page.locator(".notice.ok").inner_text().lower()
    page.get_by_role("button", name="Limpiar formulario").click()
    fill_record(page, code="E2E-FUTURE", lot="FU-1", expiry="2027-12-01")
    page.get_by_role("button", name="Registrar medicamento").click()
    assert "fuera de horizonte" in page.locator(".notice.ok").inner_text().lower()
