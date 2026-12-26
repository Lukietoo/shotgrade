"""Real sample browser tests for display-only framing and registered overlays."""
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import os,json
out=Path('test-results');out.mkdir(exist_ok=True)
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5191')

def geometry(page):
    return page.evaluate('''()=>{const v=document.querySelector('#video'),c=document.querySelector('#canvas'),s=document.querySelector('#stage');const a=v.getBoundingClientRect(),b=c.getBoundingClientRect();return {video:[a.left,a.top,a.width,a.height],canvas:[b.left,b.top,b.width,b.height],matrix:getComputedStyle(v).transform,annotationMatrix:getComputedStyle(c).transform,stage:[s.clientWidth,s.clientHeight],w:c.width,h:c.height,clock:v.currentTime,grade:document.querySelector('#filmGradeValue').textContent}}''')
def registered(g):
    assert g['video']==g['canvas'],g
    assert g['matrix']==g['annotationMatrix'],g
    assert g['w']>0 and g['h']>0

def clear_canvas(page):
    return page.locator('#canvas').evaluate("c=>!c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)")
def pose_pixels(page):
    return page.locator('#canvas').evaluate("c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]<170&&d[i+1]>165&&d[i+2]>190&&d[i+2]>d[i]&&d[i+3]>90)n++;return n>50}")
def export_report(page):
    page.locator('#viewReport').click();page.wait_for_timeout(300)
    with page.expect_download() as d:page.locator('#export').click()
    value=json.loads(d.value.path().read_text())
    page.locator('#reportDetails').evaluate('el=>el.open=false')
    page.evaluate('window.scrollTo(0,0)')
    return value

with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(base)
 expect(page.locator('#filmZoom')).to_be_disabled()
 page.locator('#realSample').click()
 expect(page.locator('#filmGrade')).to_be_visible(timeout=180000)
 page.wait_for_function('!document.querySelector("#video").seeking')
 expect(page.locator('#filmZoom')).to_be_enabled()
 before=export_report(page);g=geometry(page);registered(g);assert g['matrix']=='none'
 page.locator('#filmZoom').select_option('shooter');expect(page.locator('#stage')).to_have_class('stage shooter-zoom')
 zoomed=geometry(page);registered(zoomed);assert zoomed['matrix']!='none';assert zoomed['video'][2]>g['video'][2]*1.1;assert zoomed['grade']==g['grade'];assert zoomed['clock']==g['clock'];page.screenshot(path=str(out/'zoom-desktop.png'));assert pose_pixels(page)
 after=export_report(page);assert before==after,'display framing altered analysis export'
 # View-only zoom is retained across overlay-off and exact phase seeking.
 page.locator('#overlay').uncheck();assert clear_canvas(page);registered(geometry(page));assert geometry(page)['matrix']==zoomed['matrix']
 page.screenshot(path=str(out/'zoom-clean.png'))
 page.locator('#overlay').check();page.locator('[data-phase="0"]').click();page.wait_for_function('!document.querySelector("#video").seeking');assert geometry(page)['matrix']==zoomed['matrix'];assert pose_pixels(page)
 # Resize uses identical geometry for the two layers, including mobile layout.
 page.set_viewport_size({'width':390,'height':844});page.wait_for_timeout(250);registered(geometry(page));assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');page.screenshot(path=str(out/'zoom-mobile.png'))
 expect(page.locator('#filmZoom')).to_have_value('shooter')
 page.locator('#filmZoom').select_option('fit');registered(geometry(page));assert geometry(page)['matrix']=='none'
 page.set_viewport_size({'width':1440,'height':900});page.locator('#filmZoom').select_option('shooter');page.locator('#settings').evaluate('el=>el.open=true');page.locator('#editCrop').click();expect(page.locator('#filmZoom')).to_be_disabled();assert geometry(page)['matrix']=='none';assert page.locator('#canvas').evaluate('el=>el.classList.contains("crop-editing")');page.keyboard.press('Escape');expect(page.locator('#filmZoom')).to_be_enabled();expect(page.locator('#filmZoom')).to_have_value('fit')
 assert not errors,errors
 print('PASS sample: same source-coordinate transform, clean overlay, identical JSON, phase seek, zoom resize/mobile, crop reset',flush=True)
 # Actual local-file chooser path and real analysis, not a synthetic fixture.
 local=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
 errors=[];local.on('pageerror',lambda e:errors.append(str(e)))
 local.goto(base);local.locator('#side').select_option('right');local.locator('#shotType').select_option('jump')
 local.locator('#file').set_input_files(str(Path('public/samples/dribble-shot-hd.webm').resolve()))
 expect(local.locator('#filmGrade')).to_be_visible(timeout=180000);local.wait_for_function('!document.querySelector("#video").seeking')
 registered(geometry(local));assert pose_pixels(local)
 enabled=local.locator('#filmZoom').is_enabled()
 if enabled:
    local.locator('#filmZoom').select_option('shooter');registered(geometry(local));assert geometry(local)['matrix']!='none';local.screenshot(path=str(out/'zoom-upload.png'))
 else:
    assert 'tightly framed' in local.locator('#filmZoom').get_attribute('title')
 local.screenshot(path=str(out/'upload-film.png'))
 assert not errors,errors
 print('PASS local upload: real pose and aligned layers; zoom '+('available' if enabled else 'not needed (tight sample)'),flush=True)
 b.close()
