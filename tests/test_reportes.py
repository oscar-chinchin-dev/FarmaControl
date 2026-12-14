from pathlib import Path

from openpyxl import load_workbook


def test_technical_report_and_excel_export(technical_page, tmp_path):
    page = technical_page
    page.get_by_role("link", name="Reportes").click()
    assert "Consultando el reporte vigente" in page.locator("#main").inner_text()
    with page.expect_download() as download_info:
        page.get_by_role("button", name="Exportar revisión completa (.xlsx)").click()
    download = download_info.value
    assert download.suggested_filename.endswith(".xlsx")
    target = tmp_path / download.suggested_filename
    download.save_as(target)
    workbook = load_workbook(target, data_only=True)
    assert workbook.sheetnames == ["Medicamentos", "Resumen"]
    medicines = workbook["Medicamentos"]
    headers = [cell.value for cell in next(medicines.iter_rows(min_row=1, max_row=1))]
    assert "Código de barras" in headers and "Cantidad" in headers
    assert medicines.max_row == 16
    assert sum(row[4].value for row in medicines.iter_rows(min_row=2)) == 169
    assert workbook["Resumen"]["B2"].value == "Noviembre 2026"


def test_notifications_are_simulated_and_reported(technical_page):
    page = technical_page
    page.get_by_role("link", name="Reportes").click()
    main = page.locator("#main").inner_text()
    assert "Envíos simulados" in main
    assert "direccion.tecnica@demo.local" in main
