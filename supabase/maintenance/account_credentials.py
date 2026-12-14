"""Mantenimiento explícito de las dos cuentas existentes mediante Supabase Auth.

La contraseña nueva se recibe por entrada estándar o getpass, solo en memoria.
No requiere claves administrativas y nunca escribe contraseñas, sesiones o tokens.
update: cambia/valida contraseñas y comprueba conservación de perfiles.
verify-public: ejecuta pruebas de login/lectura con la contraseña recibida.
"""
import argparse
import getpass
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tests_supabase'))
from conftest import Api, load_credentials

ACCOUNTS = {
    'aux': ('auxiliar@farmacontrol.example', '1b959c12-26da-49ca-a748-f1b8160072e4'),
    'dt': ('dt@farmacontrol.example', '2a127c09-f39c-4d4d-a3a2-edd462e87d3d'),
}


def authenticate(email, password):
    return Api().call('/auth/v1/token?grant_type=password', {'email': email, 'password': password})


def update(password):
    load_credentials()
    ready = {}
    # Validar ambas identidades y roles antes de modificar la primera cuenta.
    for role, (email, expected_id) in ACCOUNTS.items():
        status, session = authenticate(email, password)
        already_current = status == 200
        if not already_current:
            status, session = authenticate(email, os.environ.get('FARMA_' + role.upper() + '_PASSWORD', ''))
        if status != 200 or session['user']['id'] != expected_id:
            raise RuntimeError(f'No se pudo validar la cuenta existente {role}; HTTP {status}')
        api = Api(session['access_token'])
        profile = api.rows('profiles', '&id=eq.' + expected_id)
        if len(profile) != 1 or profile[0]['role'] != role or not profile[0]['active']:
            raise RuntimeError(f'Perfil {role} no coincide con el autorizado')
        ready[role] = (api, profile, already_current)
    result = {'accounts': {}, 'passwords_saved_to_files': False, 'profiles_unchanged': True}
    for role, (email, expected_id) in ACCOUNTS.items():
        api, profile_before, already_current = ready[role]
        if not already_current:
            status, _ = api.call('/auth/v1/user', {'password': password}, method='PUT')
            if status != 200:
                raise RuntimeError(f'Actualización Auth {role}: HTTP {status}; revisar antes de repetir')
        status, verified = authenticate(email, password)
        if status != 200 or verified['user']['id'] != expected_id:
            raise RuntimeError(f'Verificación Auth {role}: HTTP {status}')
        check = Api(verified['access_token'])
        if check.rows('profiles', '&id=eq.' + expected_id) != profile_before:
            raise RuntimeError(f'El perfil {role} cambió; detener y revisar')
        result['accounts'][role] = {'id': expected_id, 'authenticated': True,
                                    'updated': not already_current, 'profile_role': role}
    target = ROOT / 'test-results' / '10-credentials-update.json'
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(result, indent=2), encoding='utf-8')
    print(json.dumps(result))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['update', 'verify-public'])
    args = parser.parse_args()
    password = getpass.getpass('Contraseña autorizada: ') if sys.stdin.isatty() else sys.stdin.readline().rstrip('\r\n')
    if not password:
        raise RuntimeError('Falta contraseña por entrada privada; no se efectuaron cambios')
    if args.action == 'update':
        update(password)
    else:
        # Pytest en Windows necesita el descriptor real de consola, no el lector privado.
        sys.stdin = sys.__stdin__
        # Estas variables viven solo durante este proceso; .env permanece intacto.
        os.environ.update(FARMA_AUX_PASSWORD=password, FARMA_DT_PASSWORD=password,
                          FARMA_REMOTE_TESTS='read',
                          FARMA_FRONTEND_URL='https://farmacontrol-urrutia.netlify.app/')
        import pytest
        raise SystemExit(pytest.main(['tests_supabase', '-q', '-p', 'no:cacheprovider', '--tb=short',
                                     '--junitxml=test-results/results-10-published-login.xml']))


if __name__ == '__main__':
    main()
