"""Comprobaciones de lectura del envío Handoff 09; nunca envía correo."""
import pytest

from conftest import login

NOTIFICATION = '00000009-0000-4000-8000-000000000002'


@pytest.mark.parametrize('role', ['aux', 'dt'])
def test_notification_status_authorized_read(accounts, role):
    rows = accounts[role]['api'].rpc('notification_status')
    sent = next((n for n in rows if n['id'] == NOTIFICATION), None)
    if not sent:
        pytest.skip('Falta el ensayo explícito Handoff 09')
    assert sent['status'] == 'enviada' and sent['attempts'] == 1
    assert sent['delivery_recipient'] == 'chinchinoj99@gmail.com'
    assert sent['provider_message_id'] and sent['sent_at']
    assert all(n['attempts'] == 0 for n in rows if not n['delivery_enabled'])


def test_notification_status_and_retry_in_frontend(page, accounts):
    login(page, accounts['dt'])
    page.locator('nav [data-nav=reportes]').click()
    page.wait_for_function('!FC.busy')
    status = page.evaluate('''id => {
      const n = FC.state().notifications.find(n => n.id === id);
      return n ? { label: FC.notificationLabel(n), retry: FC.canRetryNotification(n),
        to: n.actualTo, attempts: n.attempts } : null;
    }''', NOTIFICATION)
    if status is None:
        pytest.skip('Falta el ensayo explícito Handoff 09')
    assert status == {'label': 'Aceptada por Brevo', 'retry': False,
                      'to': 'chinchinoj99@gmail.com', 'attempts': 1}
    assert page.get_by_text('chinchinoj99@gmail.com', exact=False).count() >= 1
    assert page.get_by_text('Histórica · envío deshabilitado', exact=False).count() >= 1
    assert page.locator(f'[data-act=retry-notification][data-id="{NOTIFICATION}"]').count() == 0
    assert not page.js_errors
