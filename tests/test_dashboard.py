import re


def test_dashboard_initial_metrics_and_categories(auxiliary_page):
    page = auxiliary_page
    for label, value in [("Registros informados", "14"), ("Medicamentos distintos", "11"), ("Unidades informadas", "189")]:
        card = page.get_by_text(label, exact=True).locator("..")
        assert value in card.inner_text()
    expected = {"Vencido": "1", "Vence este mes": "2", "Crítico": "4", "Precaución": "4", "Preventivo": "2", "Fuera de horizonte": "1"}
    strip = page.get_by_label("Resumen del semáforo")
    text = strip.inner_text()
    for label, value in expected.items():
        assert label in text and value in text
    assert "14 registros activos clasificados" in page.content()


def test_dashboard_current_review_report_and_expiry_order(auxiliary_page):
    page = auxiliary_page
    assert page.get_by_text("Revisión mensual en curso").is_visible()
    assert page.get_by_text("Reporte vigente").is_visible()
    assert page.get_by_role("button", name="Continuar revisión").is_visible()
    dates = page.locator("section[aria-labelledby='up-t'] tbody td:nth-child(4)").all_inner_texts()
    assert dates == sorted(dates, key=lambda value: tuple(reversed(value.split("-"))))
    assert "Vencido hace" in page.locator("section[aria-labelledby='up-t']").inner_text()


def test_technical_dashboard_uses_consult_label(technical_page):
    assert technical_page.get_by_role("button", name="Consultar revisión").is_visible()
    assert technical_page.get_by_role("button", name="Continuar revisión").count() == 0
