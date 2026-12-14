from test_registro import fill_record, open_register


def add_record(page, code="E2E-EDIT", lot="EDIT-1", qty="3", exp="2027-01-15"):
    open_register(page)
    fill_record(page, code=code, lot=lot, quantity=qty, expiry=exp)
    page.get_by_role("button", name="Registrar medicamento").click()
    return page.evaluate(f"window.FC.state().records.find(r => r.barcode === '{code}').id")


def test_edit_record_updates_values_classification_audit_and_persistence(auxiliary_page):
    page = auxiliary_page
    record_id = add_record(page)
    page.locator("aside nav a[data-nav='revision']").click()
    page.locator(f"button[data-act='edit-rec'][data-id='{record_id}']").click()
    page.locator("#f-qty").fill("8")
    page.locator("#f-exp").fill("2027-06-15")
    page.get_by_role("button", name="Guardar cambios").click()
    page.reload(wait_until="networkidle")
    record = page.evaluate(f"window.FC.state().records.find(r => r.id === '{record_id}')")
    assert record["qty"] == 8 and record["exp"] == "2027-06-15"
    event = page.evaluate(f"window.FC.state().audit.filter(a => a.recordId === '{record_id}' && a.action === 'Modificación de medicamento')")
    assert any(item["field"] == "Cantidad" and item["after"] == "8" for item in event)


def test_annul_requires_reason_preserves_record_and_excludes_totals(auxiliary_page):
    page = auxiliary_page
    record_id = add_record(page, code="E2E-ANNUL")
    page.locator("aside nav a[data-nav='revision']").click()
    before = page.evaluate("window.FC.summary('rev-2026-12').count")
    page.locator(f"button[data-act='annul-rec'][data-id='{record_id}']").click()
    page.locator("#modal-root").get_by_role("button", name="Anular registro").click()
    assert "mínimo 5 caracteres" in page.locator("#modal-root").inner_text()
    page.locator("#an-r").fill("Motivo E2E válido")
    page.locator("#modal-root").get_by_role("button", name="Anular registro").click()
    page.reload(wait_until="networkidle")
    record = page.evaluate(f"window.FC.state().records.find(r => r.id === '{record_id}')")
    assert record["status"] == "anulado"
    assert page.evaluate("window.FC.summary('rev-2026-12').count") == before - 1
    audit = page.evaluate(f"window.FC.state().audit.find(a => a.recordId === '{record_id}' && a.action === 'Anulación de registro')")
    assert audit["reason"] == "Motivo E2E válido" and audit["revisionId"] == "rev-2026-12"
