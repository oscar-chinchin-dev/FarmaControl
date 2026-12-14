import json
from pathlib import Path

import pytest
from playwright.sync_api import Error
from conftest import login
from test_registro import open_register, fill_record
from test_edicion_anulacion import add_record
from test_revisiones import open_review, close_current_review


def snapshot(p):
    return p.evaluate("JSON.stringify(FC.state())")


def record(p, rid):
    return p.evaluate("id => FC.enrich(FC.state().records.find(r=>r.id===id))", rid)


def summary(p):
    return p.evaluate("FC.summary('rev-2026-12')")


def edit(p, rid):
    open_review(p)
    p.get_by_label('Búsqueda rápida').fill(record(p,rid)['lot'])
    p.get_by_label('Búsqueda rápida').press('Tab')
    p.locator(f"[data-act='edit-rec'][data-id='{rid}']").click()


def switch(p, name):
    p.locator('[data-act=logout]').click()
    login(p, name)


def rejected(p, expression):
    before = snapshot(p)
    result = p.evaluate("expression => {try {eval(expression);return null} catch(e){return e.message}}", expression)
    assert result
    assert snapshot(p) == before


def test_A_registration(auxiliary_page):
    p = auxiliary_page
    initial = summary(p)
    open_register(p)
    p.locator('#f-barcode').fill('000099990001')
    p.locator('#f-barcode').press('Enter')
    assert p.locator('#f-desc').input_value() == ''
    assert 'no encontrado' in p.locator('#cat-hint').inner_text()
    fill_record(p, code='000099990001', lot='A1', quantity='-2')
    before = snapshot(p)
    p.get_by_role('button', name='Registrar medicamento').click()
    assert snapshot(p) == before
    assert p.locator('#e-qty').is_visible()
    try:
        p.locator('#f-exp').fill('2026-02-30')
    except Error:
        pass
    assert p.locator('#f-exp').input_value() != '2026-02-30'
    assert p.evaluate("FC.isValidDate('2026-02-30')") is False
    rejected(p, "FC.actions.addRecord('rev-2026-12',{barcode:'E2E-DATE',desc:'Test',lot:'A',exp:'2026-02-30',qty:1})")
    fill_record(p, code='000099990001', lot='A1', quantity='3')
    p.get_by_role('button', name='Registrar medicamento').click()
    fill_record(p, code='000099990001', lot='A2', quantity='4')
    p.get_by_role('button', name='Registrar medicamento').click()
    assert p.evaluate("FC.state().records.filter(r=>r.barcode==='000099990001').length") == 2
    after = summary(p)
    assert (after['count'], after['distinct'], after['units']) == (initial['count']+2, initial['distinct']+1, initial['units']+7)
    p.locator('[data-nav=inicio]').first.click()
    assert p.locator('.kpis').inner_text().find(str(after['units'])) >= 0


def test_B_edit_validation_cancel_duplicate_totals(auxiliary_page):
    p = auxiliary_page
    rid = add_record(p, code='E2E-B', lot='B1')
    base = summary(p)
    edit(p, rid)
    p.locator('#f-qty').fill('8')
    p.locator('#f-exp').fill('2027-06-30')
    p.get_by_role('button', name='Guardar cambios').click()
    assert summary(p)['units'] == base['units'] + 5
    assert record(p,rid)['cls'] == 'preventivo'
    edit(p,rid)
    before = snapshot(p)
    p.locator('#f-qty').fill('-1')
    p.get_by_role('button', name='Guardar cambios').click()
    assert snapshot(p) == before
    p.locator('[data-act=cancel-edit]').click()
    assert snapshot(p) == before
    other = add_record(p, code='E2E-B', lot='B2')
    other = p.evaluate("FC.state().records.find(r=>r.barcode==='E2E-B' && r.lot==='B2').id")
    edit(p,other)
    before = snapshot(p)
    p.locator('#f-lot').fill('B1')
    p.locator('#f-exp').fill('2027-06-30')
    p.get_by_role('button', name='Guardar cambios').click()
    assert p.locator('[data-act=dup-ok]').is_visible()
    assert snapshot(p) == before


@pytest.mark.parametrize('closed', [True,False], ids=['closed','unauthorized'])
def test_BC_restricted_edit_annul(auxiliary_page, closed):
    p = auxiliary_page
    rid = add_record(p, code='E2E-RESTRICT')
    open_review(p)
    if closed:
        close_current_review(p)
    else:
        switch(p, 'Andrea Muñoz')
        open_review(p)
    assert p.locator(f'[data-act=edit-rec][data-id="{rid}"]').count() == 0
    assert p.locator(f'[data-act=annul-rec][data-id="{rid}"]').count() == 0
    rejected(p, f"FC.actions.updateRecord('{rid}',{{qty:9}})")
    rejected(p, f"FC.actions.annulRecord('{rid}','Motivo prueba')")


def test_C_cancel_annul(auxiliary_page):
    p = auxiliary_page
    rid = add_record(p, code='E2E-CANCEL')
    open_review(p)
    before = snapshot(p)
    p.locator(f'[data-act=annul-rec][data-id="{rid}"]').click()
    p.get_by_role('button',name='Cancelar',exact=True).click()
    assert snapshot(p) == before


@pytest.mark.parametrize('date,expected', [('2026-12-07','vencido'),('2026-12-08','mes'),('2026-12-09','mes'),('2026-12-31','mes'),('2027-01-01','critico'),('2027-02-28','critico'),('2027-03-01','precaucion'),('2027-04-30','precaucion'),('2027-05-01','preventivo'),('2027-06-30','preventivo'),('2027-07-01','fuera')])
def test_D_calendar_classification(page,date,expected):
    assert page.evaluate('FC.DEMO_TODAY') == '2026-12-08'
    assert page.evaluate('date=>FC.classify(date)',date) == expected


def test_E_start_and_duplicate(auxiliary_page):
    p = auxiliary_page
    open_review(p)
    close_current_review(p)
    before = snapshot(p)
    p.locator('#st-m').select_option('12')
    p.locator('#st-y').select_option('2026')
    p.locator('#start-form button[type=submit]').click()
    assert p.locator('#st-err').is_visible()
    assert snapshot(p) == before
    p.locator('#st-m').select_option('1')
    p.locator('#st-y').select_option('2027')
    p.locator('#start-form button[type=submit]').click()
    assert p.evaluate("FC.rev('rev-2027-01').status") == 'abierta'


def test_E_start_while_reopened(auxiliary_page):
    p = auxiliary_page
    open_review(p)
    close_current_review(p)
    switch(p,'Andrea Muñoz')
    p.locator('[data-nav=historial]').click()
    p.locator('[data-act=reopen-rev][data-id=rev-2026-12]').click()
    p.locator('#ro-r').fill('Motivo de prueba autorizado')
    p.locator('#modal-root input[name=ok]').check()
    p.locator('#modal-root button[type=submit]').click()
    switch(p,'Camila Rojas')
    open_review(p)
    assert p.locator('#start-form').count() == 0
    rejected(p,'FC.actions.startRevision(1,2027)')


def test_F_integral(auxiliary_page):
    p = auxiliary_page
    base = summary(p)
    rid = add_record(p,code='000088880001',lot='INTEGRAL',qty='3')
    assert summary(p)['units'] == base['units']+3
    edit(p,rid)
    p.locator('#f-qty').fill('8')
    p.locator('#f-exp').fill('2027-06-30')
    p.get_by_role('button',name='Guardar cambios').click()
    assert record(p,rid)['cls'] == 'preventivo'
    assert summary(p)['units'] == base['units']+8
    p.reload(wait_until='networkidle')
    login(p,'Camila Rojas')
    assert record(p,rid)['qty'] == 8
    open_review(p)
    p.get_by_label('Búsqueda rápida').fill('INTEGRAL')
    p.get_by_label('Búsqueda rápida').press('Tab')
    p.locator(f'[data-act=annul-rec][data-id="{rid}"]').click()
    p.locator('#an-r').fill('Anulacion integral ficticia')
    p.locator('#modal-root button[type=submit]').click()
    assert summary(p)['count'] == base['count']
    assert summary(p)['units'] == base['units']
    assert record(p,rid)['status'] == 'anulado'
    switch(p,'Andrea Muñoz')
    p.locator('[data-nav=historial]').click()
    p.locator('[data-tab=auditoria]').click()
    events = p.evaluate('id=>FC.state().audit.filter(a=>a.recordId===id)',rid)
    assert len(events) == 4
    assert all(e['userId']=='u1' and e['revisionId']=='rev-2026-12' and e['at'].startswith('2026-12-08T') for e in events)
    assert any(e['before']=='3' and e['after']=='8' for e in events)
    assert any(e['reason']=='Anulacion integral ficticia' for e in events)
    assert 'Anulacion integral ficticia' in p.locator('#main').inner_text()
    Path('test-results/0331-audit.json').write_text(json.dumps(events,ensure_ascii=False,indent=2),encoding='utf-8')
