"""Escrituras remotas autorizadas. Conserva los datos E2E08; no borra históricos."""
import os
import time
from pathlib import Path

import pytest
from openpyxl import load_workbook
from conftest import login

def idle(page):
    page.wait_for_function('!FC.busy')

def nav(page, route):
    page.locator('nav [data-nav=' + route + ']').click()
    idle(page)

def save_record(page, code, description, lot, expiration, quantity='3', duplicate=False):
    nav(page, 'registrar')
    for field, value in [('barcode', code), ('desc', description), ('lot', lot), ('exp', expiration), ('qty', quantity)]:
        page.locator('#f-' + field).fill(value)
    page.locator('#rec-form button[type=submit]').click()
    if duplicate:
        page.locator('[data-act=dup-ok]').click()
    idle(page)
    page.get_by_text('Medicamento registrado:', exact=False).wait_for()

def close(page):
    nav(page, 'revision')
    page.locator('[data-act=close-rev]').click()
    dialog = page.get_by_role('dialog')
    dialog.locator('[name=ok]').check()
    dialog.locator('button[type=submit]').click()
    dialog.wait_for(state='hidden', timeout=30000)
    idle(page)

def edit_quantity(page, record_id, quantity):
    nav(page, 'revision')
    page.locator(f'[data-act=edit-rec][data-id="{record_id}"]').click()
    page.locator('#f-qty').fill(quantity)
    page.locator('#rec-form button[type=submit]').click()
    idle(page)
    page.locator('#rv-notes').wait_for()

def test_authorized_remote_workflow(page, accounts, browser, server_url):
    if os.getenv('FARMA_REMOTE_TESTS') != 'write':
        pytest.skip('Requiere FARMA_REMOTE_TESTS=write y autorización de escrituras')
    aux_api, dt_api = accounts['aux']['api'], accounts['dt']['api']
    config = dt_api.rows('app_config')
    if not config or not config[0].get('dt_email'):
        pytest.skip('BLOQUEO: correo DT no configurado; se preserva la configuración existente')
    all_folios = dt_api.rows('folios')
    if any(f['status'] in ('abierta', 'reabierta') for f in all_folios):
        pytest.skip('BLOQUEO: existe un folio editable; no se altera una revisión preexistente')

    login(page, accounts['aux'])
    today = page.evaluate('FC.today()')
    year, month = map(int, today.split('-')[:2])
    occupied = {(f['year'], f['month']) for f in all_folios}
    for offset in range(120):
        y, m = divmod(year * 12 + month - 1 + offset, 12)
        if (y, m + 1) not in occupied:
            year, month = y, m + 1
            break
    run = str(time.time_ns())[-14:]
    code = '0008' + run
    future_code = '0009' + run
    marker = 'E2E08 ' + run
    description = marker + ' medicamento ficticio'
    nav(page, 'revision')
    page.locator('#st-m').select_option(str(month))
    page.locator('#st-y').fill(str(year))
    page.locator('#start-form button[type=submit]').click()
    idle(page)
    folio_id = page.evaluate('FC.currentRevision().id')
    page.locator('#rv-notes').fill(marker + ' — prueba autorizada; conservar para auditoría')
    page.locator('#notes-form button[type=submit]').click()
    idle(page)
    assert not aux_api.rows('medication_records', '&folio_id=eq.' + folio_id)

    # Rechazo controlado antes de llegar a Supabase: no éxito ni escritura local.
    nav(page, 'registrar')
    for field, value in [('barcode', code), ('desc', description), ('lot', 'E2E08-LOTE'), ('exp', today), ('qty', '3')]:
        page.locator('#f-' + field).fill(value)
    endpoint = '**/rest/v1/rpc/save_record'
    page.route(endpoint, lambda route: route.fulfill(status=400, content_type='application/json', body='{"code":"P0001","message":"E2E08 rechazo controlado sin escritura"}'))
    page.locator('#rec-form button[type=submit]').click()
    page.locator('#rec-form').get_by_text('E2E08 rechazo controlado sin escritura', exact=True).wait_for()
    assert not aux_api.rows('medication_records', '&folio_id=eq.' + folio_id)
    assert page.evaluate('FC.recordsOf(FC.currentRevision().id).length') == 0
    page.unroute(endpoint)

    save_record(page, code, description, 'E2E08-LOTE', today)
    assert page.evaluate('FC.recordsOf(FC.currentRevision().id)[0].cls') == 'vencido'
    assert not [m for m in aux_api.rows('medications') if m['barcode'] == code]
    save_record(page, code, description, 'E2E08-LOTE', today, duplicate=True)
    records = aux_api.rows('medication_records', '&folio_id=eq.' + folio_id + '&order=created_at.asc')
    assert len(records) == 2
    record_id, duplicate_id = records[0]['id'], records[1]['id']
    nav(page, 'revision')
    page.locator(f'[data-act=annul-rec][data-id="{duplicate_id}"]').click()
    dialog = page.get_by_role('dialog')
    dialog.locator('[name=reason]').fill(marker + ' anulación de duplicado ficticio')
    dialog.locator('button[type=submit]').click()
    dialog.wait_for(state='hidden')
    idle(page)
    edit_quantity(page, record_id, '7')
    future = page.evaluate("() => { const [y,m] = FC.today().split('-').map(Number); return new Date(Date.UTC(y,m+2,15)).toISOString().slice(0,10); }")
    save_record(page, future_code, marker + ' segundo medicamento', 'E2E08-OTRO', future, '2')
    close(page)
    assert dt_api.rows('published_reports', '&folio_id=eq.' + folio_id)[0]['version'] == 1
    assert {code, future_code} <= {m['barcode'] for m in dt_api.rows('medications')}

    context = browser.new_context(accept_downloads=True)
    technical = context.new_page()
    try:
        technical.goto(server_url)
        login(technical, accounts['dt'])
        nav(technical, 'reportes')
        technical.locator('#rep-sel').select_option(folio_id)
        snapshot = technical.evaluate('id => FC.report(id).records', folio_id)
        assert len(snapshot) == 2
        assert next(r for r in snapshot if r['id'] == record_id)['qty'] == 7
        nav(technical, 'historial')
        technical.locator(f'[data-act=reopen-rev][data-id="{folio_id}"]').click()
        dialog = technical.get_by_role('dialog')
        dialog.locator('[name=reason]').fill(marker + ' reapertura de prueba autorizada')
        dialog.locator('[name=ok]').check()
        dialog.locator('button[type=submit]').click()
        dialog.wait_for(state='hidden')
        idle(technical)
        page.locator('[data-act=refresh]').click()
        idle(page)
        nav(page, 'registrar')
        page.locator('#f-barcode').fill(code)
        page.locator('#f-barcode').press('Enter')
        assert page.locator('#f-desc').input_value() == description
        edit_quantity(page, record_id, '9')
        nav(technical, 'reportes')
        technical.locator('#rep-sel').select_option(folio_id)
        assert technical.evaluate('id => FC.report(id).records', folio_id) == snapshot
        assert technical.evaluate('FC.vigente().id') == folio_id
        technical.get_by_text('Folio reabierto:', exact=False).wait_for()
        tid = 'tbl-rep-' + folio_id
        technical.locator('#' + tid + '-bc').fill(code)
        assert technical.evaluate('id=>FC.tableRows(id).length', tid) == 1
        with technical.expect_download() as download:
            technical.locator('[data-act=export-filtered]').click()
        target = Path('test-results') / (marker.replace(' ', '-') + '-filtrado.xlsx')
        download.value.save_as(target)
        wb = load_workbook(target, data_only=True)
        assert wb['Medicamentos']['B2'].value == code
        assert wb['Medicamentos']['B2'].data_type == 's'
        assert wb['Medicamentos']['E2'].value == 7
        with technical.expect_download() as download:
            technical.locator('[data-act=export-rev]').click()
        target = target.with_name(marker.replace(' ', '-') + '-completo.xlsx')
        download.value.save_as(target)
        assert load_workbook(target, data_only=True)['Medicamentos'].max_row == 3

        close(page)
        nav(technical, 'reportes')
        technical.locator('#rep-sel').select_option(folio_id)
        assert technical.evaluate('id=>FC.report(id).version', folio_id) == 2
        assert technical.evaluate('id=>FC.reportRecords(id).find(r=>r.id === ' + repr(record_id) + ').qty', folio_id) == 9
        notifications = dt_api.rows('notifications', '&folio_id=eq.' + folio_id)
        assert len(notifications) == 2
        assert {n['report_version'] for n in notifications} == {1, 2}
        audit = dt_api.rows('audit_events', '&folio_id=eq.' + folio_id)
        assert {'Registro de medicamento', 'Modificación de medicamento', 'Anulación de registro', 'Cierre de revisión', 'Reapertura de revisión'} <= {a['action'] for a in audit}
        # Configuración: guardar el mismo valor prueba la conexión sin cambiarlo.
        nav(technical, 'configuracion')
        submissions = []
        technical.on('request', lambda request: submissions.append(True) if request.url.endswith('/rpc/set_dt_email') else None)
        technical.evaluate('''() => { const f = document.getElementById('cfg-form'); f.requestSubmit(); f.requestSubmit(); }''')
        idle(technical)
        assert len(submissions) == 1
        assert dt_api.rows('app_config') == config
        nav(technical, 'usuarios')
        assert technical.locator('tbody tr').count() >= 2
        nav(technical, 'estadisticas')
        assert technical.locator('.hbar').count() == 6
        assert not page.evaluate("localStorage.getItem('farmacontrol-urrutia-demo-v1')")
        assert not page.js_errors
        print(f'Datos ficticios conservados: {marker}; folio {folio_id}; dos cierres, sin limpieza remota.')
    finally:
        context.close()
