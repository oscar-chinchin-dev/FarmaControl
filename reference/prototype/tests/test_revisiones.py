import re

from conftest import login
from test_registro import fill_record, open_register


def open_review(page):
    page.locator("aside nav a[data-nav='revision']").click()
    page.get_by_text("Datos de la revisión").wait_for()


def close_current_review(page, cancel=False):
    page.locator("button[data-act='close-rev']").click()
    assert page.locator("#modal-root").get_by_text("Cerrar revisión mensual").is_visible()
    if cancel:
        page.locator("#modal-root [data-close]").last.click()
        return
    page.locator("#modal-root input[name='ok']").check()
    page.locator("#modal-root").get_by_role("button", name="Cerrar revisión").click()
    page.locator("#modal-root [data-close]").last.click()


def test_rev_01_04_05_06_open_review_notes_and_cancel(auxiliary_page):
    page = auxiliary_page
    open_review(page)
    assert "Diciembre 2026" in page.locator("#main").inner_text()
    notes = page.locator("#rv-notes")
    notes.fill("Observación E2E de revisión")
    page.get_by_role("button", name="Guardar observaciones").click()
    assert page.evaluate("window.FC.rev('rev-2026-12').notes") == "Observación E2E de revisión"
    close_current_review(page, cancel=True)
    assert page.evaluate("window.FC.rev('rev-2026-12').status") == "abierta"


def test_rev_07_08_09_10_close_blocks_edit_and_updates_report(auxiliary_page):
    page = auxiliary_page
    open_review(page)
    close_current_review(page)
    assert page.evaluate("window.FC.rev('rev-2026-12').status") == "cerrada"
    assert page.locator("button[data-act='close-rev']").count() == 0
    page.get_by_role("button", name="Cerrar sesión").click()
    login(page, "Andrea Muñoz")
    page.locator("aside nav a[data-nav='reportes']").click()
    assert "Diciembre 2026" in page.locator("#main").inner_text()
    page.locator("aside nav a[data-nav='historial']").click()
    assert page.get_by_text("Diciembre 2026", exact=False).count() >= 1


def test_rev_11_12_15_16_reopen_with_reason_and_close_again(auxiliary_page):
    page = auxiliary_page
    open_review(page)
    close_current_review(page)
    page.get_by_role("button", name="Cerrar sesión").click()
    login(page, "Andrea Muñoz")
    page.locator("aside nav a[data-nav='historial']").click()
    reopen = page.locator("button[data-act='reopen-rev'][data-id='rev-2026-12']")
    reopen.click()
    page.locator("#modal-root input[name='ok']").check()
    page.locator("#modal-root").get_by_role("button", name="Reabrir revisión").click()
    assert "al menos 10 caracteres" in page.locator("#modal-root").inner_text()
    page.locator("#modal-root textarea[name='reason']").fill("Corrección E2E autorizada")
    page.locator("#modal-root").get_by_role("button", name="Reabrir revisión").click()
    assert page.evaluate("window.FC.rev('rev-2026-12').status") == "reabierta"
    assert page.evaluate("window.FC.vigente().id") == "rev-2026-11"
    page.get_by_role("button", name="Cerrar sesión").click()
    login(page, "Camila Rojas")
    open_review(page)
    close_current_review(page)
    assert page.evaluate("window.FC.rev('rev-2026-12').status") == "cerrada"
    assert page.evaluate("window.FC.vigente().id") == "rev-2026-12"
    assert page.evaluate("window.FC.state().audit.filter(a => a.revisionId === 'rev-2026-12' && ['Cierre de revisión','Reapertura de revisión'].includes(a.action)).length") >= 3


def test_rev_13_reopen_is_blocked_while_another_review_is_editable(technical_page):
    page = technical_page
    page.locator("aside nav a[data-nav='historial']").click()
    page.locator("button[data-act='reopen-rev'][data-id='rev-2026-11']").click()
    page.locator("#modal-root textarea[name='reason']").fill("Corrección E2E autorizada")
    page.locator("#modal-root input[name='ok']").check()
    page.locator("#modal-root").get_by_role("button", name="Reabrir revisión").click()
    assert "Primero finalice la revisión en curso" in page.locator("#modal-root").inner_text()


def test_rev_e2e_01_register_close_report_reopen_and_reclose(auxiliary_page):
    page = auxiliary_page
    open_register(page)
    fill_record(page, code="E2E-CYCLE", lot="CYCLE-1", expiry="2027-01-15", quantity="5")
    page.get_by_role("button", name="Registrar medicamento").click()
    open_review(page)
    page.locator("#rv-notes").fill("Ciclo integral E2E")
    page.get_by_role("button", name="Guardar observaciones").click()
    close_current_review(page)
    page.get_by_role("button", name="Cerrar sesión").click()
    login(page, "Andrea Muñoz")
    page.locator("aside nav a[data-nav='reportes']").click()
    assert page.evaluate("window.FC.recordsOf('rev-2026-12').some(r => r.barcode === 'E2E-CYCLE')")
    page.locator("aside nav a[data-nav='historial']").click()
    page.locator("button[data-act='reopen-rev'][data-id='rev-2026-12']").click()
    page.locator("#modal-root textarea[name='reason']").fill("Ajuste de ciclo E2E")
    page.locator("#modal-root input[name='ok']").check()
    page.locator("#modal-root").get_by_role("button", name="Reabrir revisión").click()
    page.get_by_role("button", name="Cerrar sesión").click()
    login(page, "Camila Rojas")
    open_review(page)
    close_current_review(page)
    assert page.evaluate("window.FC.vigente().id") == "rev-2026-12"
