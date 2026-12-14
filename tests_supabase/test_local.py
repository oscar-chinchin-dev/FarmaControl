"""Pruebas del frontend sin credenciales ni acceso a la base remota."""
import pytest
from conftest import wait_login_ready

def test_no_demo_and_ignores_legacy_storage(browser, server_url):
    context = browser.new_context()
    context.route('https://*.supabase.co/**', lambda route: route.abort())
    context.add_init_script("localStorage.setItem('farmacontrol-urrutia-demo-v1', JSON.stringify({version:1,revisions:[{id:'legacy-fake'}]}))")
    page = context.new_page()
    try:
        page.goto(server_url)
        page.locator('#login-form button[type=submit]').wait_for()
        assert page.locator('[data-login]').count() == 0
        assert page.evaluate('FC.state().revisions.length') == 0
        assert page.evaluate('FC.state().records.length') == 0
        assert page.locator('#login-password').get_attribute('type') == 'password'
    finally:
        context.close()

def test_calendar_boundaries(page):
    page.wait_for_function('!!window.FC?.classify')
    assert page.evaluate("['2026-12-10','2026-12-11','2026-12-12','2027-01-31','2027-02-28','2027-03-31','2027-04-30','2027-05-31','2027-06-30','2027-07-01'].map(d=>FC.classify(d,'2026-12-11'))") == [
        'vencido', 'vencido', 'mes', 'critico', 'critico', 'precaucion', 'precaucion', 'preventivo', 'preventivo', 'fuera']
    assert page.evaluate("FC.chileDate('2027-01-01T01:00:00Z')") == '2026-12-31'
    assert not page.js_errors

def test_login_network_error(page):
    wait_login_ready(page)
    page.route('https://*.supabase.co/auth/v1/token*', lambda route: route.abort())
    field = page.locator('#login-username')
    if field.count():
        field.fill('AuXiLiAr')
    else:
        page.locator('#login-email').fill('offline@example.test')
    page.locator('#login-password').fill('local-only-invalid')
    page.locator('#login-form button[type=submit]').click()
    page.locator('#login-form [role=alert]').wait_for()
    assert not page.evaluate('FC.session.user')
    assert not page.locator('.app').count()

def test_sdk_unavailable_is_recoverable(browser, server_url):
    context = browser.new_context()
    context.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda route: route.abort())
    page = context.new_page()
    try:
        page.goto(server_url)
        page.locator('#login-form [role=alert]').wait_for()
        assert page.locator('#login-form button[type=submit]').is_disabled()
        assert page.locator('[data-act=retry]').is_visible()
    finally:
        context.close()
