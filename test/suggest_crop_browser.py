"""Actual wide left-shooter benchmark, licensed Mixkit 44444 (test only).
This measures opt-in crop recovery and workflow; not coaching/angle validation."""
from pathlib import Path
import os,json
from playwright.sync_api import sync_playwright,expect
path=os.getenv('SHOTGRADE_WIDE_FIXTURE')
if not path or not Path(path).exists():print('SKIP optional real wide fixture');raise SystemExit(0)
out=Path('test-results');out.mkdir(exist_ok=True)
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5187')
def export(p):
 p.locator('#reportDetails').evaluate('e=>e.open=true')
 with p.expect_download() as d:p.locator('#export').click()
 x=json.loads(Path(d.value.path()).read_text())
 p.locator('#reportDetails').evaluate('e=>e.open=false')
 p.evaluate('window.scrollTo(0,0)')
 return x
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(base);p.locator('#settings').evaluate('e=>e.open=true');p.locator('#quickAuto').uncheck()
 p.locator('#quickFocus').select_option('left')
 p.locator('#file').set_input_files(path)
 expect(p.locator('#analyze')).to_be_enabled(timeout=15000)
 p.locator('#rangeStart').fill('3.2');p.locator('#rangeEnd').fill('10.8');p.locator('#applyRange').click()
 p.locator('#shotType').select_option('jump')
 p.locator('#analyze').click();expect(p.locator('#analyze')).to_be_enabled(timeout=180000)
 prior=export(p)
 print('Original broad',prior['coverage'],prior['scene'],len(prior['shots']),flush=True)
 expect(p.locator('#reviewHelp')).to_have_text('Review suggested area ↗')
 p.locator('#reviewHelp').click()
 expect(p.locator('#reviewHelp')).to_have_text('Apply suggested area')
 expect(p.locator('#reviewCancel')).to_be_visible()
 expect(p.locator('#analyze')).to_be_disabled()
 expect(p.locator('#side')).to_be_disabled()
 expect(p.locator('#shotType')).to_be_disabled()
 expect(p.locator('#rangeStart')).to_be_disabled()
 expect(p.locator('#status')).to_contain_text('Preview only')
 assert p.locator('#canvas').evaluate('c=>c.classList.contains("crop-editing")')
 # Preview is a rectangle over source video, not a silently-applied analysis crop.
 assert p.locator('#canvas').evaluate("""c=>{let d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,n=0;for(let i=0;i<d.length;i+=4)if(d[i]===168&&d[i+1]===217&&d[i+2]===169&&d[i+3]>200)n++;return n>10}""")
 p.screenshot(path=out/'wide-suggested-preview.png')
 previewreport=export(p);assert previewreport==prior
 p.locator('#scrub').fill('5.4');p.wait_for_function('!document.querySelector("#video").seeking')
 expect(p.locator('#reviewHelp')).to_have_text('Apply suggested area')
 p.locator('#reviewCancel').click()
 expect(p.locator('#reviewHelp')).to_have_text('Review suggested area ↗')
 expect(p.locator('#analyze')).to_be_enabled()
 expect(p.locator('#side')).to_be_enabled()
 expect(p.locator('#shotType')).to_be_enabled()
 expect(p.locator('#rangeStart')).to_be_enabled()
 assert export(p)==prior
 print('PASS preview reversible, scrub, original report untouched',flush=True)
 p.locator('#reviewHelp').click()
 # Emulate phone width while maintaining explicit crop preview.
 p.set_viewport_size({'width':390,'height':844})
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.screenshot(path=out/'wide-suggested-mobile.png',full_page=True)
 p.locator('#reviewHelp').click()
 expect(p.locator('#export')).to_be_disabled()
 expect(p.locator('#analyze')).to_be_enabled()
 expect(p.locator('#shotType')).to_have_value('jump')
 p.set_viewport_size({'width':1440,'height':900})
 p.locator('#analyze').click();expect(p.locator('#analyze')).to_be_enabled(timeout=180000)
 after=export(p)
 print('Suggested region',after['crop'],'coverage',after['coverage'],'scene',after['scene'],'candidates',len(after['shots']),flush=True)
 assert after['crop']['w']<prior['crop']['w']*.9 and after['crop']['h']<prior['crop']['h']*.9
 assert after['analysisRange']==prior['analysisRange']
 assert len(after['shots'])>=1 and after['scene']['ambiguousFrames']==0,after['scene']
 assert after['shotScope']=='jump'
 expect(p.locator('#reviewHelp')).not_to_have_text('Review suggested area ↗')
 p.screenshot(path=out/'wide-suggested-result.png')
 assert not errors,errors
 print('PASS explicit apply clears stale data, preserves scope/range, actual wide motion candidate recovery',flush=True)
 b.close()
