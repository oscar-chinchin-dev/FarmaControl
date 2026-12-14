from test_registro import fill_record, open_register


def test_successful_record_is_audited_and_rejected_operation_is_not(auxiliary_page):
    page = auxiliary_page
    before = page.evaluate("window.FC.state().audit.length")
    open_register(page)
    fill_record(page, code="E2E-AUDIT", lot="AUD-1", expiry="2027-01-15")
    page.get_by_role("button", name="Registrar medicamento").click()
    assert page.evaluate("window.FC.state().audit.length") == before + 1
    audit_after_success = page.evaluate("window.FC.state().audit.length")
    page.locator("#f-barcode").fill("")
    page.get_by_role("button", name="Registrar medicamento").click()
    assert page.evaluate("window.FC.state().audit.length") == audit_after_success
