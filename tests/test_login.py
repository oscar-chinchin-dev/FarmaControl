import re

from conftest import login


def test_login_shows_demo_users_and_warning(page):
    assert page.get_by_role("button", name=re.compile("Camila Rojas")).count() == 1
    assert page.get_by_role("button", name=re.compile("Diego Fuentes")).count() == 1
    assert page.get_by_role("button", name=re.compile("Valentina Soto")).count() == 1
    assert page.get_by_role("button", name=re.compile("Andrea Muñoz")).count() == 1
    assert page.get_by_text("Inicio de sesión simulado").is_visible()


def test_auxiliary_login_identity_role_and_logout(page):
    login(page, "Camila Rojas")
    assert page.get_by_text("Camila Rojas", exact=True).count() >= 1
    assert page.evaluate("window.FC.session.user.role") == "aux"
    page.get_by_role("button", name="Cerrar sesión").click()
    assert page.get_by_role("heading", name="Iniciar sesión").is_visible()


def test_technical_login_identity_and_role(page):
    login(page, "Andrea Muñoz")
    assert page.get_by_text("Q.F. Andrea Muñoz", exact=True).count() >= 1
    assert page.evaluate("window.FC.session.user.role") == "dt"
