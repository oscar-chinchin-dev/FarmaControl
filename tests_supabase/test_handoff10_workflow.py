"""Ensayo de escritura autorizado en el folio ficticio confirmado por el usuario.

Requiere FARMA_REMOTE_TESTS=write y FARMA_HANDOFF10_WRITE=authorized.
No elimina datos ni cambia configuración, usuarios o contraseñas.
"""
import json
import os
import time
from pathlib import Path

import pytest
from openpyxl import load_workbook

from conftest import login
from test_workflow import nav, idle, save_record, edit_quantity, close

FOLIO = '62cf6d30-d3b2-4a49-bf99-fc9ea56c28b6'
TEST_EMAIL = 'chinchinoj99@gmail.com'


def test_authorized_handoff10_public_workflow(page, accounts, browser, server_url, request):
    if os.getenv('FARMA_REMOTE_TESTS') != 'write' or os.getenv('FARMA_HANDOFF10_WRITE') != 'authorized':
        pytest.skip('Ensayo H10 de escritura requiere autorización explícita y bandera propia')
    aux, dt = accounts['aux']['api'], accounts['dt']['api']
    assert server_url == 'https://farmacontrol-urrutia.netlify.app'
    f = dt.rows('folios', '&id=eq.' + FOLIO)[0]
    assert f['status'] == 'abierta', 'El ensayo ya avanzó: inspeccionar antes de repetir'
    assert not dt.rows('published_reports', '&folio_id=eq.' + FOLIO)
    # Refuerzo durante el ensayo: incluso ante un modo incorrecto solo usa el destino autorizado.
    original_config = dt.rows('app_config')
    audit_before = {a['id'] for a in dt.rows('audit_events')}
    def restore_config():
        dt.rpc('set_dt_email', p_email=original_config[0]['dt_email'])
        assert dt.rows('app_config') == original_config
        added = [a['id'] for a in dt.rows('audit_events') if a['id'] not in audit_before and a['folio_id'] is None]
        Path('test-results/10-config-restore.json').write_text(json.dumps({'configuration_restored': True, 'test_config_audit_ids': added},indent=2),encoding='utf-8')
    request.addfinalizer(restore_config)
    dt.rpc('set_dt_email', p_email=TEST_EMAIL)
    assert dt.rows('app_config')[0]['dt_email'] == TEST_EMAIL
    previous = dt.rows('medication_records', '&folio_id=eq.' + FOLIO)
    assert len(previous) == 1 and previous[0]['barcode'] == '4444'
    run = str(time.time_ns())[-14:]
    marker = 'E2E10 ' + run
    code, future_code = '0010' + run, '0011' + run
    login(page, accounts['aux'])
    nav(page, 'revision')
    page.locator('#rv-notes').fill(marker + ' - folio ficticio y registro manual previo autorizados por responsable')
    page.locator('#notes-form button[type=submit]').click()
    idle(page)
    today = page.evaluate('FC.today()')
    save_record(page, code, marker + ' medicamento ficticio', 'H10-LOTE', today)
    save_record(page, code, marker + ' medicamento ficticio', 'H10-LOTE', today, duplicate=True)
    records = aux.rows('medication_records', '&folio_id=eq.' + FOLIO + '&order=created_at.asc')
    own = [r for r in records if r['barcode'] == code]
    record_id, duplicate_id = own[0]['id'], own[1]['id']
    nav(page, 'revision')
    page.locator(f'[data-act=annul-rec][data-id="{duplicate_id}"]').click()
    dialog = page.get_by_role('dialog')
    dialog.locator('[name=reason]').fill(marker + ' anulación ficticia autorizada')
    dialog.locator('button[type=submit]').click()
    dialog.wait_for(state='hidden')
    idle(page)
    edit_quantity(page, record_id, '7')
    assert next(r for r in page.evaluate('FC.recordsOf(FC.currentRevision().id)') if r['id'] == record_id)['cls'] == 'vencido'
    future = page.evaluate("() => { const [y,m]=FC.today().split('-').map(Number);return new Date(Date.UTC(y,m+2,15)).toISOString().slice(0,10); }")
    save_record(page, future_code, marker + ' segundo ficticio', 'H10-OTRO', future, '2')
    close(page)
    first = dt.rows('published_reports', '&folio_id=eq.' + FOLIO)[0]
    assert first['version'] == 1 and len(first['records']) == 3
    notification = dt.rows('notifications', '&folio_id=eq.' + FOLIO)[0]
    assert notification['status'] == 'enviada' and notification['delivery_recipient'] == TEST_EMAIL
    assert notification['attempts'] == 1 and notification['provider_message_id']
    assert aux.call('/functions/v1/send-notification', {'notification_id': notification['id']})[0] == 409
    assert dt.rows('notifications', '&id=eq.' + notification['id'])[0]['attempts'] == 1

    context = browser.new_context(accept_downloads=True)
    technical = context.new_page()
    try:
        technical.goto(server_url)
        login(technical, accounts['dt'])
        nav(technical, 'historial')
        technical.locator(f'[data-act=reopen-rev][data-id="{FOLIO}"]').click()
        dialog = technical.get_by_role('dialog')
        dialog.locator('[name=reason]').fill(marker + ' reapertura ficticia autorizada')
        dialog.locator('[name=ok]').check()
        dialog.locator('button[type=submit]').click()
        dialog.wait_for(state='hidden')
        idle(technical)
        page.locator('[data-act=refresh]').click()
        idle(page)
        edit_quantity(page, record_id, '9')
        assert dt.rows('published_reports', '&folio_id=eq.' + FOLIO)[0] == first
        nav(technical, 'reportes')
        technical.locator('#rep-sel').select_option(FOLIO)
        technical.get_by_text('Folio reabierto:', exact=False).wait_for()
        tid = 'tbl-rep-' + FOLIO
        technical.locator('#' + tid + '-bc').fill(code)
        with technical.expect_download() as download:
            technical.locator('[data-act=export-filtered]').click()
        target = Path('test-results') / (marker.replace(' ', '-') + '-filtrado.xlsx')
        download.value.save_as(target)
        wb = load_workbook(target, data_only=True)
        assert wb['Medicamentos']['B2'].value == code
        assert wb['Medicamentos']['E2'].value == 7
        with technical.expect_download() as download:
            technical.locator('[data-act=export-rev]').click()
        target = target.with_name(marker.replace(' ', '-') + '-completo.xlsx')
        download.value.save_as(target)
        assert load_workbook(target, data_only=True)['Medicamentos'].max_row == 4
        close(page)
        final = dt.rows('published_reports', '&folio_id=eq.' + FOLIO)[0]
        assert final['version'] == 2
        assert next(r for r in final['records'] if r['id'] == record_id)['quantity'] == 9
        notifications = dt.rows('notifications', '&folio_id=eq.' + FOLIO)
        assert len(notifications) == 2
        assert all(n['status'] == 'enviada' and n['attempts'] == 1 and n['delivery_recipient'] == TEST_EMAIL for n in notifications)
        assert dt.rows('medication_records', '&id=eq.' + previous[0]['id'])[0] == previous[0]
        technical.reload()
        technical.locator('.who').wait_for(state='attached')
        nav(technical, 'reportes')
        technical.locator('#rep-sel').select_option(FOLIO)
        assert technical.evaluate('id=>FC.report(id).version', FOLIO) == 2
        result = {'folio_id': FOLIO, 'marker': marker, 'final_status': dt.rows('folios', '&id=eq.' + FOLIO)[0]['status'],
                  'report_version': 2, 'manual_record_unchanged': True, 'snapshot_preserved_during_corrections': True,
                  'excel_filtered_and_full_verified': True, 'duplicate_http': 409,
                  'notifications': [{k: n[k] for k in ('id','report_version','status','attempts','delivery_recipient','provider_message_id')} for n in notifications]}
        Path('test-results/10-public-workflow.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
        assert not page.js_errors
    finally:
        context.close()
