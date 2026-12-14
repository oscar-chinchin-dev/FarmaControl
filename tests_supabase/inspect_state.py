"""Evidencia remota de solo lectura. Nunca imprime credenciales ni configuración."""
import json
import os
from pathlib import Path
from conftest import Api, ROOT, load_credentials

load_credentials()
status, session = Api().call('/auth/v1/token?grant_type=password', {
    'email': 'dt@farmacontrol.example', 'password': os.environ['FARMA_DT_PASSWORD'],
})
if status != 200:
    raise SystemExit('No se pudo autenticar DT para la inspección')
api = Api(session['access_token'])
folios = [f for f in api.rows('folios') if f['notes'].startswith('E2E08 ')]
result = {'test_folios': [], 'incremental_reads_installed': {}, 'profiles_count': len(api.rows('profiles'))}
for f in folios:
    reports = api.rows('published_reports', '&folio_id=eq.' + f['id'])
    result['test_folios'].append({
        'id': f['id'], 'period': f"{f['year']}-{f['month']:02}", 'status': f['status'], 'marker': f['notes'].split(' — ')[0],
        'report_version': reports[0]['version'] if reports else None,
        'published_records': len(reports[0]['records']) if reports else 0,
        'notifications': len(api.rows('notifications', '&folio_id=eq.' + f['id'])),
        'audit_events': len(api.rows('audit_events', '&folio_id=eq.' + f['id'])),
    })
for function in ['dashboard_publication', 'user_directory']:
    status, _ = api.call('/rest/v1/rpc/' + function, {})
    result['incremental_reads_installed'][function] = status == 200
target = ROOT / 'test-results' / 'handoff-08-state.json'
target.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(result, ensure_ascii=True))
