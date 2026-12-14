from pathlib import Path
import pytest
from openpyxl import load_workbook
from conftest import login
from test_edicion_anulacion import add_record
from test_revisiones import open_review,close_current_review
from test_tablas_034 import set_filter,clear,verify


def export(p,filtered,name):
    if not p.evaluate('!!window.XLSX'):
        pytest.skip('BLOQUEADA: SheetJS no disponible desde CDN')
    with p.expect_download() as info:
        p.locator('[data-act=export-filtered]' if filtered else '[data-act=export-rev]').click()
    download=info.value
    assert download.suggested_filename.endswith('.xlsx')
    path=Path('test-results')/name
    download.save_as(path)
    return load_workbook(path,data_only=True)


def validate(p,wb,expected,rev):
    assert wb.sheetnames==['Medicamentos','Resumen']
    ws=wb['Medicamentos']
    assert [c.value for c in ws[1]]==['Mes y año de la revisión','Código de barras','Descripción del medicamento','Lote','Cantidad','Fecha de vencimiento','Clasificación','Fecha de registro','Responsable']
    actual=list(ws.iter_rows(min_row=2,values_only=True))
    labels=p.evaluate('Object.fromEntries(Object.entries(FC.CLASSES).map(([k,v])=>[k,v.label]))')
    projected=lambda r:(r['barcode'],r['desc'],r['lot'],r['qty'],'-'.join(reversed(r['exp'].split('-'))),labels[r['cls']])
    assert sorted(tuple(row[1:7]) for row in actual)==sorted(projected(r) for r in expected)
    assert all(c.data_type=='s' for c in list(ws.columns)[1][1:])
    summary=wb['Resumen']
    assert summary['B5'].value==len(expected)
    assert summary['B6'].value==sum(r['qty'] for r in expected)
    full=p.evaluate('id=>FC.summary(id)',rev)
    for row,(cls,values) in zip(summary.iter_rows(min_row=9,max_row=14),full['by'].items()):
        assert (row[0].value,row[1].value,row[2].value)==(labels[cls],values['count'],values['units'])


def test_D_full_filtered_empty_export(technical_page):
    p=technical_page
    p.locator('[data-nav=reportes]').click()
    tid='tbl-rep-rev-2026-11'
    expected=p.evaluate("FC.recordsOf('rev-2026-11')")
    p.locator(f'#{tid}-results').get_by_label('Página siguiente').click()
    wb=export(p,False,'034-full-november.xlsx')
    validate(p,wb,expected,'rev-2026-11')
    assert wb['Resumen']['B2'].value=='Noviembre 2026'
    set_filter(p,tid,'cls','critico')
    filtered=[r for r in expected if r['cls']=='critico']
    validate(p,export(p,True,'034-filtered-november.xlsx'),filtered,'rev-2026-11')
    set_filter(p,tid,'q','NO-MATCH-034')
    downloads=[]
    p.on('download',lambda d:downloads.append(d))
    p.locator('[data-act=export-filtered]').click()
    assert 'No hay resultados para exportar' in p.locator('#toast').inner_text()
    assert downloads==[]


def test_E_xlsx_integral(auxiliary_page):
    p=auxiliary_page
    for code,lot,qty,exp in [('000077770001','XLS-01','5','2027-01-15'),('E2E-XLS02','XLS-02','7','2027-02-15'),('E2E-XLS03','XLS-03','9','2027-05-15')]:
        rid=add_record(p,code=code,lot=lot,qty=qty,exp=exp)
    open_review(p)
    set_filter(p,'tbl-rev','lot','XLS-03')
    p.locator(f'[data-act=annul-rec][data-id="{rid}"]').click()
    p.locator('#an-r').fill('Anulacion de prueba Excel')
    p.locator('#modal-root button[type=submit]').click()
    close_current_review(p)
    p.locator('[data-act=logout]').click()
    login(p,'Andrea Muñoz')
    p.locator('[data-nav=reportes]').click()
    tid='tbl-rep-rev-2026-12'
    full=p.evaluate("FC.recordsOf('rev-2026-12')")
    assert not any(r['lot']=='XLS-03' for r in full)
    set_filter(p,tid,'lot','XLS-0')
    set_filter(p,tid,'cls','critico')
    filtered=[r for r in full if r['lot'].startswith('XLS-0') and r['cls']=='critico']
    verify(p,tid,filtered)
    validate(p,export(p,True,'034-integral-filtered.xlsx'),filtered,'rev-2026-12')
    clear(p,tid)
    validate(p,export(p,False,'034-integral-full.xlsx'),full,'rev-2026-12')
    assert len(full)>len(filtered)==2
