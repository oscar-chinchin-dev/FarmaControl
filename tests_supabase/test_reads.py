import uuid
from pathlib import Path
import pytest
from conftest import Api, login, wait_login_ready

@pytest.mark.parametrize('role', ['aux', 'dt'])
def test_auth_reload_logout(page, accounts, role):
    login(page, accounts[role])
    assert page.evaluate('FC.session.user.role') == role
    page.reload()
    page.locator('.who').wait_for(timeout=30000)
    assert page.evaluate('FC.session.user.role') == role
    page.locator('[data-act=logout]').click()
    page.locator('#login-form').wait_for()
    assert not page.evaluate('FC.session.user')
    assert not page.js_errors

def test_wrong_credentials(page, accounts):
    wait_login_ready(page)
    if page.locator('#login-username').count():
        page.locator('#login-username').fill(accounts['aux']['username'])
    else:
        page.locator('#login-email').fill(accounts['aux']['email'])
    page.locator('#login-password').fill('E2E08-deliberadamente-incorrecta')
    page.locator('#login-form button[type=submit]').click()
    page.locator('#login-form').get_by_text('Usuario o contraseña incorrectos.' if page.locator('#login-username').count() else 'Correo o contraseña incorrectos.', exact=True).wait_for()
    assert not page.evaluate('FC.session.user')

def test_rls_and_rpc_permissions(accounts):
    aux, dt = accounts['aux']['api'], accounts['dt']['api']
    random_id = str(uuid.uuid4())
    status, _ = Api().call('/rest/v1/folios?select=id')
    assert status in (401, 403)
    for table in ['published_reports', 'audit_events', 'notifications']:
        assert aux.rows(table) == []
    for api in [aux, dt]:
        status, _ = api.call('/rest/v1/profiles?id=eq.' + random_id, {'role': 'dt'}, method='PATCH')
        assert status in (401, 403)
    status, _ = dt.call('/rest/v1/rpc/close_folio', {'p_folio_id': random_id})
    assert status in (400, 403)  # 400: ambos perfiles autorizados, UUID inexistente; 403: despliegue anterior.
    status, _ = aux.call('/rest/v1/rpc/reopen_folio', {'p_folio_id': random_id, 'p_reason': 'E2E08 sin autorización'})
    assert status == 403

def test_incremental_read_endpoints(accounts):
    dt, aux = accounts['dt']['api'], accounts['aux']['api']
    status, dashboard = dt.call('/rest/v1/rpc/dashboard_publication', {})
    if status == 404:
        pytest.skip('PENDIENTE: autorizar/aplicar 20261211010000_frontend_reads.sql')
    assert status == 200
    aux_dashboard = aux.rpc('dashboard_publication')
    assert aux_dashboard == dashboard
    assert len(dashboard.get('upcoming', [])) <= 8
    assert all(u['email'] is None for u in aux.rpc('user_directory'))
    directory = dt.rpc('user_directory')
    assert any(u['id'] == accounts['dt']['id'] and u['email'] == accounts['dt']['email'] for u in directory)

@pytest.mark.parametrize('width,height', [(320,844), (390,844), (768,1024), (1366,768)])
def test_responsive(page, accounts, width, height):
    page.set_viewport_size({'width': width, 'height': height})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    login(page, accounts['aux'])
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    page.screenshot(path=str(Path('test-results') / f'08-dashboard-{width}.png'), full_page=True)
    assert not page.js_errors

def test_real_date_and_all_categories(page, accounts):
    login(page, accounts['aux'])
    values = page.evaluate('''() => {
      const today = FC.today();
      const [y,m] = today.split('-').map(Number);
      const date = offset => { const d = new Date(Date.UTC(y,m-1+offset,28)); return d.toISOString().slice(0,10); };
      return [FC.classify(today), FC.classify(date(1)), FC.classify(date(3)), FC.classify(date(5)), FC.classify(date(7)), FC.today()];
    }''')
    assert values[:5] == ['vencido', 'critico', 'precaucion', 'preventivo', 'fuera']
    assert 'Fecha de la demostración' not in page.locator('body').inner_text()

def test_dt_modules_and_empty_states(page, accounts):
    login(page, accounts['dt'])
    for route in ['revision', 'historial', 'reportes', 'estadisticas', 'usuarios', 'configuracion']:
        page.locator('nav [data-nav=' + route + ']').click()
        page.wait_for_function('!FC.busy')
        assert not page.js_errors
        assert page.locator('#main').inner_text().strip()
