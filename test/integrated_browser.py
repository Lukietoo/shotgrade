"""Integrated real-video editor + coaching test (actual S9, no simulated metrics)."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os,json
root=Path(os.getenv('SHOTGRADE_ROOT',str(Path(__file__).resolve().parents[1])))
out=Path(os.getenv('SHOTGRADE_OUTPUT',str(root/'test-results')))
out.mkdir(exist_ok=True)
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5187')
def seek(p,t):
    p.locator('#scrub').evaluate('(e,t)=>{e.value=t;e.dispatchEvent(new Event("input",{bubbles:true}));}',t)
    p.wait_for_function('!document.querySelector("#video").seeking')
def retrieve(p):
    p.locator('#reportDetails').evaluate('(e)=>e.open=true')
    with p.expect_download() as d:p.locator('#export').click()
    return json.loads(Path(d.value.path()).read_text())
def geometry(p):
    return p.evaluate("""()=>{const v=document.querySelector('#video'),c=document.querySelector('#canvas');const r=x=>{let a=x.getBoundingClientRect();return [a.x,a.y,a.width,a.height]};return {video:r(v),canvas:r(c),vStyle:getComputedStyle(v).transform,cStyle:getComputedStyle(c).transform}}""")
def aligned(p):
    g=geometry(p)
    assert all(abs(a-b)<.6 for a,b in zip(g['video'],g['canvas'])),g
def load(p):
    p.goto(base)
    p.locator('#side').select_option('right');p.locator('#shotType').select_option('jump')
    p.locator('#file').set_input_files(str(root/'public/samples/dribble-shot-hd.webm'))
    expect(p.locator('#filmGrade')).to_be_visible(timeout=180000)
    expect(p.locator('#filmGradeValue')).not_to_have_text('No grade')
    p.wait_for_function('!document.querySelector("#video").seeking')
    expect(p.locator('#cueJump')).to_be_visible()
    expect(p.locator('#filmZoom')).to_be_enabled()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    p=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    requests=[];p.on('request',lambda r:requests.append(r.url))
    load(p)
    initial=retrieve(p)
    p.locator('#reportDetails').evaluate('(e)=>e.open=false');p.evaluate('scrollTo(0,0)')
    aligned(p)
    g0=geometry(p)
    zoom=p.locator('#filmZoom').locator('option').all()
    zv=[o.get_attribute('value') for o in zoom if 'shooter' in (o.inner_text() or '').lower()]
    assert zv,zv
    p.locator('#filmZoom').select_option(zv[0])
    aligned(p)
    g1=geometry(p)
    assert g1!=g0,(g0,g1)
    p.locator('#cueJump').click()
    p.wait_for_function('!document.querySelector("#video").seeking')
    expect(p.locator('#filmCue')).to_be_visible(timeout=10000)
    t=float(p.locator('#scrub').input_value())
    displayed=p.locator('#filmCue').inner_text()
    shot=initial['shots'][0]
    assert any(abs(t-m.get('evidence',{}).get('time',-10))<.08 for m in shot['tips']), (t,shot['tips'])
    print('Integrated cue:',t,displayed,flush=True)
    aligned(p)
    p.screenshot(path=str(out/'integrated-cue.png'))
    # No stale coaching when moving away from the evidence or hiding overlay.
    seek(p,0.4);expect(p.locator('#filmCue')).to_be_hidden()
    p.locator('#cueJump').click();expect(p.locator('#filmCue')).to_be_visible(timeout=10000)
    p.locator('#overlay').uncheck();expect(p.locator('#filmCue')).to_be_hidden()
    assert p.locator('#canvas').evaluate("c=>!c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)")
    aligned(p)
    p.locator('#overlay').check()
    p.locator('#cueJump').click();expect(p.locator('#filmCue')).to_be_visible(timeout=10000)
    p.set_viewport_size({'width':1110,'height':720});p.wait_for_timeout(350);aligned(p)
    final=retrieve(p)
    assert initial['crop']==final['crop'] and initial['shots']==final['shots'] and initial['coverage']==final['coverage'], 'Zoom/cue altered analysis!'
    # Provisional hand selection must not show stale, confirmed advice.
    p.locator('#side').select_option('auto')
    expect(p.locator('#filmCue')).to_be_hidden()
    # Reset source and no stale overlay.
    p.locator('#settings').evaluate('(e)=>e.open=true')
    p.locator('#quickAuto').uncheck()
    p.locator('#file').set_input_files(str(root/'public/samples/above-head-shot.webm'))
    expect(p.locator('#status')).to_contain_text('Video ready',timeout=15000)
    expect(p.locator('#filmCue')).to_be_hidden()
    expect(p.locator('#filmZoom')).to_be_disabled()
    assert not errors,errors
    assert all(x.startswith(base) or x.startswith('blob:') or x.startswith('data:') for x in requests),requests
    m=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    load(m)
    m.locator('#filmZoom').select_option(zv[0])
    m.locator('#cueJump').tap()
    expect(m.locator('#filmCue')).to_be_visible(timeout=10000)
    aligned(m)
    assert m.evaluate('document.documentElement.scrollWidth <= innerWidth')
    m.screenshot(path=str(out/'integrated-mobile-cue.png'),full_page=True)
    print('PASS full-frame file upload, zoom/canvas registration, real cue timestamp, clean overlay, resize, immutable report, camera-hand and source reset, mobile, offline requests',flush=True)
    b.close()
