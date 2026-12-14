"""Ensayo explícito Handoff 09: nunca imprime credenciales ni reenvía históricos.

snapshot: solo lectura, antes de crear el folio ficticio por SQL Editor.
send: un único ensayo real concurrente; exige notificación nueva, cero intentos.
verify: solo lectura, confirma conservación de todas las filas preexistentes.
"""
import argparse
import hashlib
import json
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from conftest import Api, load_credentials

FOLIO = '00000009-0000-4000-8000-000000000001'
NOTIFICATION = '00000009-0000-4000-8000-000000000002'
TEST_EMAIL = 'chinchinoj99@gmail.com'
TABLES = ['profiles', 'medications', 'folios', 'medication_records',
          'published_reports', 'audit_events', 'notifications', 'app_config']
EVIDENCE = Path('test-results')


def authenticate(role):
    status, session = Api().call('/auth/v1/token?grant_type=password', {
        'email': ('auxiliar' if role == 'aux' else 'dt') + '@farmacontrol.example',
        'password': os.environ['FARMA_' + role.upper() + '_PASSWORD'],
    })
    if status != 200:
        raise RuntimeError(f'Auth {role}: HTTP {status}')
    return Api(session['access_token'])


def digest(row):
    return hashlib.sha256(json.dumps(row, sort_keys=True, ensure_ascii=True).encode()).hexdigest()


def snapshot(api):
    result = {}
    for table in TABLES:
        rows = api.rows(table)
        result[table] = {str(r.get('id', r.get('folio_id', r.get('barcode')))): digest(r) for r in rows}
    return result


def save(name, data):
    EVIDENCE.mkdir(exist_ok=True)
    (EVIDENCE / name).write_text(json.dumps(data, indent=2, ensure_ascii=True), encoding='utf-8')


def state(api):
    n = api.rows('notifications', '&id=eq.' + NOTIFICATION)
    assert len(n) == 1, 'Falta la notificación ficticia específica'
    f = api.rows('folios', '&id=eq.' + FOLIO)[0]
    r = api.rows('published_reports', '&folio_id=eq.' + FOLIO)[0]
    assert f['notes'].startswith('E2E09 '), 'No es el folio ficticio autorizado'
    assert f['status'] == 'cerrada' and r['version'] == 1
    assert n[0]['folio_id'] == FOLIO and n[0]['delivery_enabled']
    return n[0], f, r


def send(aux, dt):
    n, f, r = state(dt)
    assert n['status'] == 'no_enviada' and n['attempts'] == 0, 'Ya hubo un intento: no repetir'
    before_closed = digest(f), digest(r)
    path = '/functions/v1/send-notification'
    body = {'notification_id': NOTIFICATION}
    checks = {}
    checks['anonymous_http'] = Api().call(path, body)[0]
    checks['invalid_session_http'] = Api('invalid-session').call(path, body)[0]
    checks['arbitrary_recipient_http'] = aux.call(path, {**body, 'recipient': TEST_EMAIL})[0]
    assert checks == {'anonymous_http': 401, 'invalid_session_http': 401, 'arbitrary_recipient_http': 400}
    assert (digest(state(dt)[1]), digest(state(dt)[2])) == before_closed
    checks['rejected_request_preserved_closure'] = True
    for name, params in [
        ('claim_notification', {'p_id': NOTIFICATION, 'p_actor': f['closed_by']}),
        ('finish_notification', {'p_id': NOTIFICATION, 'p_attempt': NOTIFICATION,
                                'p_status': 'enviada', 'p_recipient': TEST_EMAIL,
                                'p_message_id': 'not-accepted', 'p_error': None}),
    ]:
        for role, api in [('aux', aux), ('dt', dt)]:
            status, _ = api.call('/rest/v1/rpc/' + name, params)
            assert status == 403, f'{name}: acceso cliente {role} no rechazado'
    assert state(dt)[0]['attempts'] == 0
    # Se prueba la carrera sobre la MISMA notificación; SQL solo permite un envío.
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: aux.call(path, body), range(2)))
    checks['concurrent_http'] = sorted(status for status, _ in responses)
    assert checks['concurrent_http'] == [200, 409], 'Revisar estado antes de cualquier nuevo intento'
    accepted = next(result for status, result in responses if status == 200)
    assert accepted['status'] == 'enviada', 'Brevo no confirmó aceptación; no repetir automáticamente'
    assert accepted['recipient'] == TEST_EMAIL
    final, final_f, final_r = state(dt)
    assert final['status'] == 'enviada' and final['attempts'] == 1
    assert final['delivery_recipient'] == TEST_EMAIL and final['provider_message_id'] and final['sent_at']
    checks['duplicate_after_success_http'] = aux.call(path, body)[0]
    assert checks['duplicate_after_success_http'] == 409
    assert state(dt)[0]['attempts'] == 1
    assert (digest(final_f), digest(final_r)) == before_closed
    checks.update(notification_id=NOTIFICATION, folio_id=FOLIO,
                  status=final['status'], attempts=final['attempts'],
                  delivery_recipient=final['delivery_recipient'],
                  provider_message_id=final['provider_message_id'], sent_at=final['sent_at'],
                  closure_and_report_unchanged=True, receipt='pending_manual_confirmation')
    save('09-notification-remote.json', checks)
    print(json.dumps(checks, ensure_ascii=True))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['snapshot', 'send', 'verify'])
    args = parser.parse_args()
    load_credentials()
    dt = authenticate('dt')
    if args.action == 'snapshot':
        assert not dt.rows('folios', '&id=eq.' + FOLIO), 'El folio de ensayo ya existe'
        baseline = snapshot(dt)
        save('09-before-fixture.json', baseline)
        print(json.dumps({'baseline_counts': {t: len(r) for t, r in baseline.items()}}))
    elif args.action == 'send':
        send(authenticate('aux'), dt)
    else:
        baseline = json.loads((EVIDENCE / '09-before-fixture.json').read_text(encoding='utf-8'))
        current = snapshot(dt)
        for table, rows in baseline.items():
            assert all(current[table].get(key) == fingerprint for key, fingerprint in rows.items()), f'Diferencia preexistente: {table}'
        old = [n for n in dt.rows('notifications') if n['id'] in baseline['notifications']]
        assert all(not n['delivery_enabled'] and n['attempts'] == 0 and n['status'] == 'no_enviada' for n in old)
        result = {'all_preexisting_rows_sha256_identical': True, 'historical_notifications_untouched': len(old),
                  'current_counts': {t: len(r) for t, r in current.items()}}
        save('09-preservation-after.json', result)
        print(json.dumps(result))


if __name__ == '__main__':
    main()
