"""Actual S1 pose inference in a synthetic left-subject layout (licensed source modified);
validates the proposed landscape demo upload path, not independent coaching accuracy.
"""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
clip=Path('/tmp/shotgrade-left-demo.webm')
if not clip.exists(): print('SKIP optional left layout fixture');raise SystemExit(0)
out=Path('test-results');out.mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1440,'height':1080},accept_downloads=True)
 page.goto(os.getenv('SHOTGRADE_URL','http://127.0.0.1:5178'));page.locator('#settings').evaluate('(e)=>e.open=true');page.locator('#reportDetails').evaluate('(e)=>e.open=true')
 expect(page.locator('#quickAuto')).to_be_checked()
 page.locator('#quickFocus').select_option('left');page.locator('#shotType').select_option('jump')
 page.locator('#file').set_input_files(str(clip))
 expect(page.locator('#score')).not_to_have_text('—',timeout=180000)
 expect(page.locator('#analyze')).to_be_enabled(timeout=180000)
 expect(page.locator('#shots button')).to_have_count(1)
 with page.expect_download() as d:page.locator('#export').click()
 d.value.save_as(str(out/'quick-left.json'))
 r=json.loads((out/'quick-left.json').read_text())
 assert r['crop']=={'x':0,'y':0,'w':.62,'h':1}
 assert r['source']=='local-video' and r['score'] is not None
 assert abs(float(page.locator('#scrub').input_value())-r['shots'][0]['releaseTime'])<.02
 print('PASS auto-upload left preset, actual source-derived pose inference, automatic evidence jump',r['coverage'],r['shots'][0]['releaseTime'])
 page.screenshot(path=str(out/'quick-left.png'),full_page=True)
 page.locator('#quickAuto').uncheck()
 page.locator('#file').set_input_files(str(clip));expect(page.locator('#analyze')).to_be_enabled(timeout=15000)
 expect(page.locator('#score')).to_have_text('—')
 expect(page.locator('#status')).to_contain_text('Video ready')
 expect(page.locator('#cropState')).to_have_text('Shooter area selected');page.locator('#shotType').select_option('jump')
 print('PASS manual upload opt-out preserves selected left framing')
 # Start real decoding from a just-requested, potentially still-pending seek.
 page.locator('#scrub').evaluate('(el)=>{el.value=1.0;el.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#analyze").click()}')
 expect(page.locator('#analyze')).to_be_enabled(timeout=180000)
 expect(page.locator('#score')).not_to_have_text('—')
 # Verify display-frame callbacks rather than only sparse timeupdate events.
 page.evaluate('''() => {const v=document.querySelector("#video");window.framesPresented=0;const original=v.requestVideoFrameCallback?.bind(v);if(original)v.requestVideoFrameCallback=cb=>original((t,m)=>{window.framesPresented++;cb(t,m)})}''')
 page.locator('#scrub').evaluate('(el)=>{el.value=0;el.dispatchEvent(new Event("input",{bubbles:true}))}')
 page.wait_for_function('!document.querySelector("#video").seeking')
 page.locator('#play').click()
 page.wait_for_function('window.framesPresented >= 5',timeout=10000)
 page.locator('#play').click()
 assert abs(float(page.locator('#scrub').input_value())-page.locator('#video').evaluate('(v)=>v.currentTime'))<.15
 count=page.evaluate('window.framesPresented');page.wait_for_timeout(300)
 assert page.evaluate('window.framesPresented')<=count+1
 print('PASS decoded-frame playback callbacks, synchronized time, pause cancellation')
 b.close()
