"""Login local por alias, usando las contraseñas existentes del entorno privado."""
import pytest
from conftest import login


@pytest.mark.parametrize('role,alias', [('aux', ' AuXiLiAr '), ('dt', 'qUiMiCo')])
def test_username_login_case_insensitive(page, accounts, role, alias):
    if not page.locator('#login-username').count():
        pytest.skip('El frontend publicado aún utiliza login por correo')
    assert page.locator('#login-username').get_attribute('type') == 'text'
    assert page.get_by_label('Usuario', exact=True).count() == 1
    assert page.locator('#login-email').count() == 0
    login(page, {**accounts[role], 'username': alias})
    assert page.evaluate('FC.session.user.role') == role
    page.locator('[data-act=logout]').click()
    page.locator('#login-username').wait_for()
    assert not page.evaluate('FC.session.user')
