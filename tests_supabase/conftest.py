"""Pruebas reales optativas; no registra tokens, contraseñas ni trazas Auth."""
import json
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError

import pytest
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = 'https://mzfxwqaazkzjbuohztgr.supabase.co'
KEY = 'sb_publishable_P-5oJmANSwQarXhMQieKsA_Fp-NKn6x'

class Sensitive(dict):
    def __repr__(self):
        return '<credenciales omitidas>'

def load_credentials():
    # Lectura local, sin imprimir contenido ni añadir dependencias dotenv.
    path = ROOT / '.env'
    if path.exists():
        for line in path.read_text(encoding='utf-8-sig').splitlines():
            key, sep, value = line.strip().removeprefix('export ').partition('=')
            if sep and key.strip() in ('FARMA_AUX_PASSWORD', 'FARMA_DT_PASSWORD'):
                os.environ.setdefault(key.strip(), value.strip().strip('\"\''))

class Api:
    def __init__(self, token=None):
        self.token = token

    def call(self, path, body=None, method=None):
        headers = {'apikey': KEY, 'Content-Type': 'application/json'}
        if self.token:
            headers['Authorization'] = 'Bearer ' + self.token
        request = Request(URL + path, data=json.dumps(body).encode() if body is not None else None,
                          headers=headers, method=method)
        try:
            with urlopen(request, timeout=30) as response:
                raw = response.read()
                return response.status, json.loads(raw) if raw else None
        except HTTPError as error:
            raw = json.loads(error.read())
            # El llamador nunca recibe el request, que contiene credenciales.
            return error.code, raw

    def rpc(self, name, **params):
        status, value = self.call('/rest/v1/rpc/' + name, params)
        assert status in (200, 204), f'RPC {name}: HTTP {status}; código {value.get("code") if isinstance(value, dict) else "desconocido"}'
        return value

    def rows(self, table, query=''):
        status, value = self.call('/rest/v1/' + table + '?select=*' + query)
        assert status == 200, f'Lectura {table}: HTTP {status}'
        return value

@pytest.fixture(scope='session')
def accounts():
    if os.getenv('FARMA_REMOTE_TESTS') not in ('read', 'write'):
        pytest.skip('Pruebas remotas desactivadas: FARMA_REMOTE_TESTS=read o write')
    load_credentials()
    result = Sensitive()
    for role in ('aux', 'dt'):
        password = os.getenv('FARMA_' + role.upper() + '_PASSWORD')
        if not password:
            pytest.skip('Falta una contraseña local de prueba')
        email = ('auxiliar' if role == 'aux' else 'dt') + '@farmacontrol.example'
        status, session = Api().call('/auth/v1/token?grant_type=password', {'email': email, 'password': password})
        assert status == 200, f'Auth {role}: HTTP {status}'
        result[role] = Sensitive(api=Api(session['access_token']), email=email, username='auxiliar' if role == 'aux' else 'Quimico', password=password, id=session['user']['id'])
    return result

@pytest.fixture(scope='session')
def server_url():
    if os.getenv('FARMA_FRONTEND_URL'):
        yield os.environ['FARMA_FRONTEND_URL'].rstrip('/')
        return
    class QuietHandler(SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(ROOT / 'index')))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield f'http://127.0.0.1:{server.server_port}'
    server.shutdown()
    thread.join()

@pytest.fixture(scope='session')
def browser():
    with sync_playwright() as pw:
        instance = pw.chromium.launch(headless=True)
        yield instance
        instance.close()

@pytest.fixture
def page(browser, server_url):
    context = browser.new_context(accept_downloads=True, viewport={'width': 1366, 'height': 768})
    p = context.new_page()
    p.js_errors = []
    p.on('pageerror', lambda error: p.js_errors.append(str(error)))
    p.goto(server_url)
    yield p
    context.close()

def wait_login_ready(page):
    page.wait_for_function("document.querySelector('#login-form button[type=submit]')?.disabled === false")


def login(page, account):
    wait_login_ready(page)
    if page.locator('#login-username').count():
        page.locator('#login-username').fill(account['username'])
    else:
        # Permite verificar el despliegue anterior mientras se revisa/publica el nuevo login.
        page.locator('#login-email').fill(account['email'])
    page.locator('#login-password').fill(account['password'])
    page.locator('#login-form button[type=submit]').click()
    try:
        page.locator('.who').wait_for(state='attached', timeout=30000)
    except Exception:
        # Diagnóstico de UI sin valores de inputs, contraseñas, tokens ni sesión.
        diagnostic = page.evaluate('''() => ({error: FC.ui.error || '', busy: !!FC.busy,
          role: FC.session.user?.role || null,
          formValid: document.getElementById('login-form')?.checkValidity() ?? null})''')
        raise AssertionError('Login sin confirmación: ' + json.dumps(diagnostic, ensure_ascii=True)) from None
    page.wait_for_function('!FC.busy')
