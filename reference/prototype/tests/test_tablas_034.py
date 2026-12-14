import pytest
from conftest import login
from playwright.sync_api import expect


def open_table(p, module):
    if module == 'revision':
        p.locator('aside [data-nav=revision]').click()
        return 'tbl-rev', 'rev-2026-12'
    p.locator(f'[data-nav={module}]').click()
    if module == 'historial':
        p.locator('[data-act=detail-rev][data-id=rev-2026-11]').click()
        return 'tbl-det-rev-2026-11', 'rev-2026-11'
    return 'tbl-rep-rev-2026-11', 'rev-2026-11'


def rows(p, tid):
    result = []
    for row in p.locator(f'#{tid}-results tbody tr').all():
        cells = row.locator('td').all_inner_texts()
        result.append((cells[0], cells[2], cells[3], int(cells[5].replace('.', ''))))
    return result


def key(r):
    return (r['barcode'], r['lot'], '-'.join(reversed(r['exp'].split('-'))), r['qty'])


def set_filter(p, tid, field, value):
    control = p.locator(f'[data-table="{tid}"] [data-f="{field}"]')
    if control.evaluate('(e)=>e.tagName') == 'SELECT':
        control.select_option(value)
    else:
        control.fill(value)
        control.press('Tab')


def clear(p, tid):
    p.locator(f'#{tid}-results [data-clear]').click()


def verify(p,tid,expected):
    assert sorted(rows(p,tid)) == sorted(key(r) for r in expected)
    text = p.locator(f'#{tid}-results .table-foot').inner_text()
    assert f'{len(expected)} resultados' in text
    assert f"{sum(r['qty'] for r in expected)} unidades" in text


@pytest.mark.parametrize('module', ['revision','historial','reportes'])
def test_filters_all_fields(page, module):
    p = page
    login(p,'Camila Rojas' if module=='revision' else 'Andrea Muñoz')
    tid,rev = open_table(p,module)
    data = p.evaluate('id=>FC.recordsOf(id)',rev)
    first = data[0]
    conditions = [
        ('barcode',first['barcode'],lambda r:r['barcode']==first['barcode']),
        ('desc',first['desc'],lambda r:r['desc']==first['desc']),
        ('lot',first['lot'],lambda r:r['lot']==first['lot']),
        ('cls','preventivo',lambda r:r['cls']=='preventivo'),
        ('user',first['userId'],lambda r:r['userId']==first['userId']),
        ('expMonth',first['exp'][:7],lambda r:r['exp'][:7]==first['exp'][:7]),
    ]
    for field,value,predicate in conditions:
        set_filter(p,tid,field,value)
        verify(p,tid,[r for r in data if predicate(r)])
        clear(p,tid)
    set_filter(p,tid,'from','2026-12-01')
    set_filter(p,tid,'to','2027-01-31')
    verify(p,tid,[r for r in data if '2026-12-01'<=r['exp']<='2027-01-31'])
    set_filter(p,tid,'barcode',first['barcode'])
    verify(p,tid,[r for r in data if '2026-12-01'<=r['exp']<='2027-01-31' and r['barcode']==first['barcode']])
    clear(p,tid)
    zero = next(r for r in data if r['barcode'].startswith('0'))
    set_filter(p,tid,'barcode',zero['barcode'])
    verify(p,tid,[r for r in data if r['barcode']==zero['barcode']])
    set_filter(p,tid,'q','NO-MATCH-034')
    verify(p,tid,[])
    clear(p,tid)
    assert len(rows(p,tid))==10


@pytest.mark.parametrize('module',['revision','historial','reportes'])
def test_pagination_sorting(page,module):
    p=page
    login(p,'Camila Rojas' if module=='revision' else 'Andrea Muñoz')
    tid,rev=open_table(p,module)
    data=p.evaluate('id=>FC.recordsOf(id)',rev)
    area=p.locator(f'#{tid}-results')
    assert area.get_by_label('Página anterior').is_disabled()
    initial=rows(p,tid)
    area.get_by_label('Página siguiente').click()
    last=rows(p,tid)
    assert area.get_by_label('Página siguiente').is_disabled()
    assert sorted(initial+last)==sorted(key(r) for r in data)
    area.get_by_label('Página anterior').click()
    assert rows(p,tid)==initial
    for direction in [1,-1]:
        area.locator('[data-sort=qty]').click()
        actual=rows(p,tid)
        area.get_by_label('Página siguiente').click()
        actual+=rows(p,tid)
        values=[r[3] for r in actual]
        assert values==sorted(values,reverse=direction==-1)
        set_filter(p,tid,'cls','critico')
        filtered=[r for r in data if r['cls']=='critico']
        verify(p,tid,filtered)
        quantities=[r[3] for r in rows(p,tid)]
        assert quantities==sorted(quantities,reverse=direction==-1)
        assert area.get_by_label('Página anterior').is_disabled()
        clear(p,tid)


def test_clear_filter_first_click(technical_page):
    p=technical_page
    tid,_=open_table(p,'reportes')
    p.get_by_label('Búsqueda rápida').fill('NO-MATCH-034')
    # Reproduce un clic directo sin retirar antes el foco del campo.
    p.get_by_role('button',name='Limpiar filtros').click()
    expect(p.get_by_label('Búsqueda rápida')).to_have_value('',timeout=2000)
