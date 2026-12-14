from test_registro import fill_record, open_register


def test_record_persists_after_reload_in_same_context(auxiliary_page):
    page = auxiliary_page
    open_register(page)
    fill_record(page, code="E2E-PERSIST", lot="PERSIST-1", expiry="2027-01-15", quantity="7")
    page.get_by_role("button", name="Registrar medicamento").click()
    page.reload(wait_until="networkidle")
    assert page.evaluate("window.FC.state().records.some(r => r.barcode === 'E2E-PERSIST')")
    assert page.evaluate("window.FC.state().audit.some(a => a.action === 'Registro de medicamento')")
