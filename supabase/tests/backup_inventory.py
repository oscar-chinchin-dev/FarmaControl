"""Respaldo de datos de aplicación por RLS DT. No exporta claves ni contraseñas."""
import hashlib
import json
import os
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tests_supabase'))
from conftest import Api, load_credentials

ROOT = Path(__file__).resolve().parents[2]
TABLES = ['profiles', 'medications', 'folios', 'medication_records',
          'published_reports', 'audit_events', 'notifications', 'app_config']


def main():
    load_credentials()
    status, session = Api().call('/auth/v1/token?grant_type=password', {
        'email': 'dt@farmacontrol.example', 'password': os.environ['FARMA_DT_PASSWORD']})
    assert status == 200, f'Auth DT HTTP {status}'
    api = Api(session['access_token'])
    data = {}
    for table in TABLES:
        rows = []
        order = 'folio_id' if table == 'published_reports' else 'barcode' if table == 'medications' else 'id'
        for offset in range(0, 1000000, 500):
            page = api.rows(table, f'&order={order}.asc&offset={offset}&limit=500')
            rows.extend(page)
            if len(page) < 500:
                break
        else:
            raise RuntimeError('Se alcanzó el límite preventivo de respaldo')
        data[table] = rows
    data['user_directory'] = api.rpc('user_directory')
    timestamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    target = ROOT / '.backups' / ('handoff10-' + timestamp)
    target.mkdir(parents=True)
    raw = json.dumps(data, ensure_ascii=False, sort_keys=True, indent=2).encode('utf-8')
    (target / 'application-data.json').write_bytes(raw)
    shutil.copytree(ROOT / 'supabase' / 'migrations', target / 'migrations')
    manifest = {'created_at_utc': timestamp, 'project_ref': 'mzfxwqaazkzjbuohztgr',
                'sha256': hashlib.sha256(raw).hexdigest(), 'counts': {t: len(data[t]) for t in TABLES},
                'scope': '8 public application tables plus authorized user directory and source migrations',
                'excludes': 'Auth password hashes, sessions, identities, secrets and managed internal schemas'}
    (target / 'manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
    assert json.loads((target / 'application-data.json').read_text(encoding='utf-8')) == data
    print(json.dumps({'backup_directory': str(target), 'verified_sha256': manifest['sha256'], 'counts': manifest['counts']}))
    print(json.dumps({'folios': [{k: f[k] for k in ('id', 'year', 'month', 'status', 'notes')} for f in data['folios']],
                      'catalog': [{k: m[k] for k in ('barcode', 'description')} for m in data['medications']],
                      'profiles': [{k: p[k] for k in ('id', 'name', 'role', 'active')} for p in data['profiles']],
                      'config_dt_matches_final': data['app_config'][0]['dt_email'] == 'direcciontecnica.farmaurrutia@gmail.com'}, ensure_ascii=True))


if __name__ == '__main__':
    main()
