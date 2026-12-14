import re


def test_report_filters_sort_and_empty_result(technical_page):
    page = technical_page
    page.locator("aside nav a[data-nav='reportes']").click()
    query = page.get_by_label("Búsqueda rápida")
    query.fill("Losartán")
    assert "1 resultados" in page.locator("#tbl-rep-rev-2026-11-results").inner_text()
    # Losartán vence el 28-11-2026: corresponde al mes de cierre (05-11), no a 1–2 meses.
    page.get_by_label("Clasificación").select_option("mes")
    assert "1 resultados" in page.locator("#tbl-rep-rev-2026-11-results").inner_text()
    page.get_by_label("Búsqueda rápida").fill("sin-coincidencia-e2e")
    assert "No hay medicamentos" in page.locator("#tbl-rep-rev-2026-11-results").inner_text()
    query.press('Tab')
    page.get_by_role("button", name="Limpiar filtros").click()
    assert "15 resultados" in page.locator("#tbl-rep-rev-2026-11-results").inner_text()
    page.locator("#tbl-rep-rev-2026-11-results button[data-sort='qty']").click()
    values = page.locator("#tbl-rep-rev-2026-11-results td.num").all_inner_texts()
    assert values
