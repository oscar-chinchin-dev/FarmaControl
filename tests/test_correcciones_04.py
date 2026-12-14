from pathlib import Path
import json
import pytest
from playwright.sync_api import expect
from conftest import login
from test_tablas_034 import open_table


@pytest.mark.parametrize('width,height',[(1920,1080),(1366,768),(768,1024),(390,844),(320,844)])
def test_navigation_accessible(page,width,height):
    p=page
    p.set_viewport_size({'width':width,'height':height})
    assert p.locator('.login-card').bounding_box()['width']<=520
    p.screenshot(path=f'test-results/04-login-{width}.png',full_page=True)
    login(p,'Andrea Muñoz')
    for link in p.locator('aside nav a').all():
        link.scroll_into_view_if_needed()
        assert link.is_visible()
        box=link.bounding_box()
        assert box['x']>=0 and box['x']<width
        assert box['x']+box['width']<=width
    sizes=p.evaluate("({viewport:innerWidth,document:document.documentElement.scrollWidth,navWidth:document.querySelector('nav').clientWidth,navScroll:document.querySelector('nav').scrollWidth})")
    assert sizes['document']<=width
    Path(f'test-results/04-sizes-{width}.json').write_text(json.dumps(sizes),encoding='utf-8')
    p.screenshot(path=f'test-results/04-dashboard-navigation-{width}.png',full_page=True)
    p.locator('aside [data-nav=revision]').click()
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.screenshot(path=f'test-results/04-table-{width}.png',full_page=True)


@pytest.mark.parametrize('module',['revision','historial','reportes'])
def test_first_click_all_modules(page,module):
    p=page
    login(p,'Camila Rojas' if module=='revision' else 'Andrea Muñoz')
    tid,rev=open_table(p,module)
    p.locator(f'[data-table="{tid}"] [data-f=cls]').select_option('critico')
    q=p.get_by_label('Búsqueda rápida')
    q.fill('NO-MATCH-04')
    p.screenshot(path=f'test-results/04-{module}-filtered.png',full_page=True)
    p.get_by_role('button',name='Limpiar filtros').click()
    expect(q).to_have_value('')
    expect(p.locator(f'[data-table="{tid}"] [data-f=cls]')).to_have_value('')
    count=p.evaluate('id=>FC.summary(id).count',rev)
    assert f'{count} resultados' in p.locator(f'#{tid}-results .table-foot').inner_text()
    p.screenshot(path=f'test-results/04-{module}-cleared.png',full_page=True)
    q.fill('NO-MATCH-04')
    assert '0 resultados' in p.locator(f'#{tid}-results .table-foot').inner_text()
