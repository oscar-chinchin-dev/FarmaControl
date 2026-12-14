import json
import os
from pathlib import Path
import pytest
from conftest import login

OUT=Path('test-results/05-final')


@pytest.fixture(autouse=True)
def observe_05(page,request):
    issues=[]
    page.on('pageerror',lambda e:issues.append({'pageerror':str(e)}))
    page.on('requestfailed',lambda r:issues.append({'url':r.url,'failure':r.failure}))
    yield
    OUT.mkdir(exist_ok=True,parents=True)
    (OUT/(request.node.name.replace('/','_')+'-issues.json')).write_text(json.dumps(issues,ensure_ascii=False,indent=2),encoding='utf-8')


@pytest.mark.parametrize('w,h',[(320,844),(360,844),(390,844),(768,1024),(1366,768),(1920,1080)])
def test_login_badges_contained(page,w,h):
    p=page
    p.set_viewport_size({'width':w,'height':h})
    OUT.mkdir(exist_ok=True,parents=True)
    phase=os.getenv('VIS_PHASE','after')
    p.screenshot(path=OUT/f'login-{phase}-{w}.png',full_page=True)
    metrics=p.locator('.user-opt').evaluate_all("els=>els.map(e=>{let a=e.getBoundingClientRect(),b=e.querySelector('.role').getBoundingClientRect();return {left:a.left,right:a.right,badgeLeft:b.left,badgeRight:b.right}})")
    (OUT/f'login-{phase}-{w}.json').write_text(json.dumps(metrics),encoding='utf-8')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert all(m['badgeLeft']>=m['left'] and m['badgeRight']<=m['right'] for m in metrics)
    assert p.locator('.login-card').bounding_box()['width']<=520
    assert p.locator('.user-opt').count()==4
    login(p,'Camila Rojas')


def test_visual_gallery(page):
    p=page
    OUT.mkdir(exist_ok=True,parents=True)
    login(p,'Camila Rojas')
    p.screenshot(path=OUT/'dashboard.png',full_page=True)
    p.locator('aside [data-nav=registrar]').click()
    p.screenshot(path=OUT/'registro-formulario.png',full_page=True)
    p.locator('aside [data-nav=revision]').click()
    p.screenshot(path=OUT/'revision.png',full_page=True)
    p.locator('[data-act=close-rev]').click()
    p.screenshot(path=OUT/'modal-cierre.png',full_page=True)
    p.get_by_role('button',name='Cancelar',exact=True).click()
    p.locator('[data-act=logout]').click()
    login(p,'Andrea Muñoz')
    for route in ['historial','reportes','estadisticas','usuarios','configuracion']:
        p.locator(f'aside [data-nav={route}]').click()
        p.screenshot(path=OUT/f'{route}.png',full_page=True)
    p.locator('aside [data-nav=reportes]').click()
    p.locator('.email').screenshot(path=OUT/'notificacion.png')
    p.locator('aside [data-nav=historial]').click()
    p.locator('[data-tab=auditoria]').click()
    p.screenshot(path=OUT/'auditoria.png',full_page=True)
    p.locator('[data-tab=revisiones]').click()
    p.locator('[data-act=reopen-rev][data-id=rev-2026-11]').click()
    p.screenshot(path=OUT/'modal-reapertura.png',full_page=True)
    p.get_by_role('button',name='Cancelar',exact=True).click()
    p.set_viewport_size({'width':390,'height':844})
    p.locator('aside [data-nav=inicio]').click()
    p.screenshot(path=OUT/'dashboard-navegacion-movil.png',full_page=True)
    p.locator('aside [data-nav=revision]').click()
    wrap=p.locator('.table-wrap').first
    wrap.evaluate('e=>e.scrollLeft=e.scrollWidth')
    p.screenshot(path=OUT/'tabla-scroll-interno.png',full_page=True)
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
