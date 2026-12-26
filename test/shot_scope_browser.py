"""Actual S9 local upload: unconfirmed scope must withhold score everywhere.
Optional external PLOS shot-type boundary fixtures are licensed, not packaged."""
import os,json,csv
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
out=Path(os.getenv('SHOTGRADE_OUTPUT',str(root/'test-results')));out.mkdir(exist_ok=True)
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5187')
def report(p):
 p.locator('#reportDetails').evaluate('e=>e.open=true')
 with p.expect_download() as d:p.locator('#export').click()
 r=json.loads(d.value.path().read_text())
 p.locator('#reportDetails').evaluate('e=>e.open=false');p.evaluate('window.scrollTo(0,0)')
 return r
def withheld(r,scope):
 assert r['shotScope']==scope and r['score'] is None
 for s in r['shots']:
  assert s['score'] is None and not s['tips'] and s['scoreWithheldReason']
  assert all(m['score'] is None and m['tip'] is None for m in s['metrics'])
def check_status(p,r):
 status=p.locator('#status').inner_text()
 assert str(len(r['shots']))+' candidate' in status if len(r['shots']) else ('No shot-like motion' in status or 'Not enough visible pose' in status or 'Multiple pose detections' in status)
 if len(r['shots']):assert str(round(r['coverage']*100))+'% usable' in status
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
 requests=[];errors=[];p.on('request',lambda r:requests.append(r.url));p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(base);p.locator('#side').select_option('right')
 expect(p.locator('#shotType')).to_have_value('unconfirmed')
 p.locator('#file').set_input_files(root/'public/samples/dribble-shot-hd.webm')
 expect(p.locator('#filmGrade')).to_be_visible(timeout=180000)
 expect(p.locator('#filmGradeValue')).to_have_text('No grade')
 expect(p.locator('#cueJump')).to_be_hidden()
 expect(p.locator('#reviewHelp')).to_have_text('Confirm shot type ↗')
 p.locator('#reviewHelp').click();assert p.locator('#shotType').evaluate('e=>document.activeElement===e')
 raw=report(p);withheld(raw,'unconfirmed')
 assert len(raw['shots'])==1 and all(m['value'] is not None for m in raw['shots'][0]['metrics'])
 # Explicit type selection uses retained sampled frames, without model load or scan.
 count=sum('pose_landmarker_lite.task' in r for r in requests)
 p.locator('#shotType').select_option('jump')
 expect(p.locator('#filmGradeLabel')).to_have_text('2D form estimate')
 expect(p.locator('#filmGradeValue')).not_to_have_text('No grade')
 expect(p.locator('#cueJump')).to_be_visible()
 yes=report(p)
 assert yes['shotScope']=='jump' and yes['score'] is not None and yes['series']==raw['series']
 assert yes['shots'][0]['metrics'][0]['value']==raw['shots'][0]['metrics'][0]['value']
 assert sum('pose_landmarker_lite.task' in r for r in requests)==count
 check_status(p,yes)
 p.locator('#shotType').select_option('other')
 expect(p.locator('#filmGradeValue')).to_have_text('No grade')
 expect(p.locator('#cueJump')).to_be_hidden()
 other=report(p);withheld(other,'other');assert other['series']==yes['series']
 p.locator('#reportDetails').evaluate('e=>e.open=true')
 with p.expect_download() as d:p.locator('#exportCsv').click()
 row=next(csv.DictReader(Path(d.value.path()).open()))
 assert row['shot_scope']=='other' and row['score']=='' and row['arm_extension_deg']
 with p.expect_download() as d:p.locator('#exportReport').click()
 html=Path(d.value.path()).read_text()
 assert 'Other or uncertain motion' in html and 'jump/set-shot coaching is not applicable' in html
 p.locator('#reportDetails').evaluate('e=>e.open=false');p.evaluate('window.scrollTo(0,0)')
 p.locator('#shotType').select_option('jump')
 p.locator('#side').select_option('left')
 r=report(p);check_status(p,r)
 print('PASS real actual upload, local-only scope confirmation/revoke, JSON/CSV/HTML withholding, hand status',flush=True)
 # A changed local range cannot silently reuse scope chosen for previous analysis.
 p.locator('#settings').evaluate('e=>e.open=true')
 p.locator('#rangeStart').fill('0');p.locator('#rangeEnd').fill('4')
 p.locator('#applyRange').click()
 expect(p.locator('#shotType')).to_have_value('unconfirmed')
 expect(p.locator('#filmGrade')).to_be_hidden()
 p.locator('#shotType').select_option('jump');p.locator('#rangeEnd').fill('3.8');p.locator('#applyRange').click()
 expect(p.locator('#shotType')).to_have_value('unconfirmed')
 # New local video never inherits confirmation from existing shot.
 p.locator('#settings').evaluate('e=>e.open=true');p.locator('#quickAuto').uncheck()
 p.locator('#file').set_input_files(root/'public/samples/above-head-shot.webm')
 expect(p.locator('#status')).to_contain_text('Video ready',timeout=15000)
 expect(p.locator('#shotType')).to_have_value('unconfirmed')
 expect(p.locator('#filmGrade')).to_be_hidden()
 # Named licensed instructional examples are known above-head shots, not auto classified.
 p.locator('#trySample').click()
 expect(p.locator('#filmGrade')).to_be_visible(timeout=180000)
 expect(p.locator('#shotType')).to_have_value('jump')
 p.screenshot(path=out/'scope-s1.png')
 assert not errors,errors
 print('PASS new source/range resets assumption; disclosed S1 example preselects known shot type',flush=True)
 # Deliberate sample-decode failure must not carry its known type into a local clip.
 p.route('**/samples/above-head-shot.webm',lambda r:r.fulfill(status=200,content_type='video/webm',body='invalid video'))
 p.locator('#trySample').click()
 expect(p.locator('#status')).to_contain_text('Unsupported video codec',timeout=15000)
 expect(p.locator('#shotType')).to_have_value('jump') # prior valid S1 remains in review
 expect(p.locator('#filmGrade')).to_be_visible()
 expect(p.locator('#status')).to_contain_text('Previous film and review retained')
 p.unroute('**/samples/above-head-shot.webm')
 p.locator('#file').set_input_files(root/'public/samples/dribble-shot-hd.webm')
 expect(p.locator('#status')).to_contain_text('Video ready',timeout=15000)
 expect(p.locator('#shotType')).to_have_value('unconfirmed')
 print('PASS failed known sample never confers scope on next local video',flush=True)
 b.close()
