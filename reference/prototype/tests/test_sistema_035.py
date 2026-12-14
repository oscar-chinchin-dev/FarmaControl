import json
from pathlib import Path
import pytest
from conftest import login
from test_pendientes_0331 import switch, rejected, snapshot, summary, edit, record
from test_edicion_anulacion import add_record
from test_revisiones import open_review, close_current_review


def reload_login(p,name):
    p.reload(wait_until='networkidle')
    login(p,name)


def reopen(p):
    p.locator('aside [data-nav=historial]').click()
    p.locator('[data-act=reopen-rev][data-id=rev-2026-12]').click()
    p.locator('#ro-r').fill('Reapertura para testing ficticio')
    p.locator('#modal-root input[name=ok]').check()
    p.locator('#modal-root button[type=submit]').click()


@pytest.mark.parametrize('name,role',[('Camila Rojas','aux'),('Andrea Muñoz','dt')])
def test_A_permissions(page,name,role):
    p=page
    login(p,name)
    routes=p.evaluate('FC.ROUTES.map(r=>({id:r.id,ok:FC.can(FC.session.user,r.perm)}))')
    for route in routes:
        assert p.locator(f'aside [data-nav="{route["id"]}"]').count()==int(route['ok'])
    expressions = (["FC.actions.reopenRevision('rev-2026-11','Motivo suficientemente largo')","FC.actions.setConfig({dtEmail:'test@demo.local'})","FC.actions.resetDemo()"] if role=='aux' else ["FC.actions.startRevision(1,2027)","FC.actions.addRecord('rev-2026-12',{})","FC.actions.updateRecord(FC.state().records[0].id,{})","FC.actions.annulRecord(FC.state().records[0].id,'Motivo ficticio')","FC.actions.saveNotes('rev-2026-12','nota')","FC.actions.closeRevision('rev-2026-12')"])
    for expression in expressions:
        rejected(p,expression)
    switch(p,'Andrea Muñoz' if role=='aux' else 'Camila Rojas')
    assert p.evaluate('FC.session.user.role')!=role
    assert p.locator('aside [data-nav=configuracion]').count()==int(role=='aux')


def test_C_configuration(technical_page):
    p=technical_page
    original=p.evaluate('FC.buildSeed()')
    p.locator('[data-nav=configuracion]').click()
    assert p.locator('#cfg-mail').input_value()=='direccion.tecnica@demo.local'
    assert p.locator('#cfg-h').get_attribute('readonly') is not None
    assert p.get_by_role('button',name='Cancelar',exact=True).count()==0
    before=snapshot(p)
    p.locator('#cfg-mail').fill('invalido')
    p.locator('#cfg-form button').click()
    assert p.locator('#cfg-err').is_visible()
    assert snapshot(p)==before
    p.locator('#cfg-mail').fill('testing035@demo.local')
    p.locator('#cfg-form button').click()
    reload_login(p,'Andrea Muñoz')
    assert p.evaluate('FC.state().config.dtEmail')=='testing035@demo.local'
    switch(p,'Camila Rojas')
    open_review(p)
    close_current_review(p)
    assert p.evaluate('FC.state().notifications.at(-1).to')=='testing035@demo.local'
    switch(p,'Andrea Muñoz')
    p.locator('[data-nav=configuracion]').click()
    before=snapshot(p)
    p.locator('[data-act=reset-demo]').click()
    assert p.get_by_role('dialog').is_visible()
    p.get_by_role('button',name='Cancelar',exact=True).click()
    assert snapshot(p)==before
    p.locator('[data-act=reset-demo]').click()
    p.locator('#modal-root button[type=submit]').click()
    assert p.evaluate('FC.state()')==original


def assert_stats(p):
    data=p.evaluate("FC.recordsOf('rev-2026-12')")
    expected=p.evaluate("FC.summary('rev-2026-12')")
    p.locator('aside [data-nav=estadisticas]').click()
    assert [int(s) for s in p.locator('.hbar>.num').all_inner_texts()]==[v['count'] for v in expected['by'].values()]
    monthly={}
    for r in data:
        monthly[r['exp'][:7]]=monthly.get(r['exp'][:7],0)+r['qty']
    assert [int(s.replace('.','')) for s in p.locator('[aria-label="Unidades por mes de vencimiento"] .v').all_inner_texts()]==[monthly[k] for k in sorted(monthly)]
    historical=p.evaluate('FC.revisions().reverse().map(r=>FC.summary(r.id))')
    assert [int(s) for s in p.locator('svg.line text').all_text_contents()[::2]]==[r['count'] for r in historical]
    assert [int(s.replace('.','')) for s in p.locator('[aria-label="Unidades por revisión"] .v').all_inner_texts()]==[r['units'] for r in historical]
    return expected


def test_D_statistics_with_annulled_and_closed(auxiliary_page):
    p=auxiliary_page
    rid=add_record(p,code='E2E-STAT-035',lot='STAT035')
    open_review(p)
    p.locator(f'[data-act=annul-rec][data-id="{rid}"]').click()
    p.locator('#an-r').fill('Anulacion para estadisticas')
    p.locator('#modal-root button[type=submit]').click()
    close_current_review(p)
    switch(p,'Andrea Muñoz')
    result=assert_stats(p)
    assert (result['count'],result['units'])==(14,189)
    p.locator('[data-nav=reportes]').click()
    assert '14 registros' in p.locator('#main').inner_text()
    assert '189 unidades' in p.locator('#main').inner_text()
    p.locator('[data-nav=historial]').click()
    assert p.locator('[data-act=detail-rev][data-id=rev-2026-12]').is_visible()


def test_E_users_matrix(technical_page):
    p=technical_page
    p.locator('[data-nav=usuarios]').click()
    tables=p.locator('#main table')
    users=p.evaluate('FC.USERS.map(u=>[u.name,FC.ROLES[u.role],u.email])')
    assert [row.locator('td').all_inner_texts()[:3] for row in tables.nth(0).locator('tbody tr').all()]==users
    perms=p.evaluate('FC.PERMS')
    rows=tables.nth(1).locator('tbody tr').all()
    assert len(rows)==len(perms)
    for row,(_,label,roles) in zip(rows,perms):
        assert row.locator('td').nth(0).inner_text()==label
        for i,role in enumerate(['aux','dt'],1):
            assert ('Sí' in row.locator('td').nth(i).inner_text())==(role in roles)


def test_F_notifications(auxiliary_page):
    p=auxiliary_page
    original=p.evaluate('FC.state().notifications')
    open_review(p)
    close_current_review(p,cancel=True)
    assert p.evaluate('FC.state().notifications')==original
    close_current_review(p)
    first=p.evaluate('FC.state().notifications.at(-1)')
    assert first['to']=='direccion.tecnica@demo.local' and first['status']=='simulada'
    assert 'Diciembre 2026' in first['subject']
    switch(p,'Andrea Muñoz')
    p.locator('[data-nav=reportes]').click()
    email=p.locator('.email').inner_text()
    assert 'no enviada' in email and '14' in email and '189' in email
    assert p.locator('.email .semstrip b').all_inner_texts()==['1','2','4','4','2','1']
    reopen(p)
    reload_login(p,'Andrea Muñoz')
    assert p.evaluate("FC.rev('rev-2026-12').status")=='reabierta'
    switch(p,'Camila Rojas')
    open_review(p)
    close_current_review(p)
    reload_login(p,'Camila Rojas')
    notifications=p.evaluate('FC.state().notifications')
    assert notifications[:len(original)]==original
    assert len(notifications)==len(original)+2
    assert notifications[-1]['id']!=first['id']
    assert notifications[-1]['revisionId']==first['revisionId']


def test_G_system_integral(auxiliary_page,browser,server_url):
    p=auxiliary_page
    rid=add_record(p,code='E2E-SYS035',lot='SYS035',qty='3')
    edit(p,rid)
    p.locator('#f-qty').fill('8')
    p.get_by_role('button',name='Guardar cambios').click()
    p.locator('#rv-notes').fill('Observaciones sistema 035')
    p.get_by_role('button',name='Guardar observaciones').click()
    reload_login(p,'Camila Rojas')
    assert record(p,rid)['qty']==8
    assert p.evaluate("FC.rev('rev-2026-12').notes")=='Observaciones sistema 035'
    open_review(p)
    close_current_review(p)
    switch(p,'Andrea Muñoz')
    p.locator('[data-nav=reportes]').click()
    assert p.evaluate('FC.vigente().id')=='rev-2026-12'
    assert summary(p)['units']==197
    assert p.locator('[data-act=edit-rec]').count()==0 and p.locator('[data-act=annul-rec]').count()==0
    assert '197' in p.locator('.email').inner_text()
    assert_stats(p)
    p.locator('[data-nav=historial]').click()
    p.locator('[data-tab=auditoria]').click()
    assert 'SYS035' in p.locator('#main').inner_text()
    state=p.evaluate('FC.state()')
    context=p.context
    p.close()
    new=context.new_page()
    new.goto(server_url,wait_until='networkidle')
    assert new.evaluate('FC.state()')==state
    login(new,'Andrea Muñoz')
    new.close()
    independent=browser.new_context()
    try:
        fresh=independent.new_page()
        fresh.goto(server_url,wait_until='networkidle')
        assert fresh.evaluate("FC.summary('rev-2026-12').units")==189
        assert fresh.evaluate("FC.rev('rev-2026-12').status")=='abierta'
    finally:
        independent.close()
