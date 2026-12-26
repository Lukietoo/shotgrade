"""Optional licensed PLOS S2/S3/S5/S8 test-only boundary clips.
This tests explicit scope gating, NOT automatic shot type classification or model accuracy.
Set SHOTGRADE_BOUNDARY_DIR to the directory containing muted s002.webm, s003.webm, s005.webm, s008.webm.
See BENCHMARKS.md and source DOI 10.1371/journal.pone.0128885.
"""
from pathlib import Path
import os,json
from playwright.sync_api import sync_playwright,expect
folder=os.getenv('SHOTGRADE_BOUNDARY_DIR')
if not folder:print('SKIP optional licensed shot-type boundary files');raise SystemExit(0)
folder=Path(folder)
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5187')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 q=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
 q.goto(base)
 q.locator('#settings').evaluate('(e)=>e.open=true');q.locator('#reportDetails').evaluate('(e)=>e.open=true')
 q.locator('#quickAuto').uncheck()
 for n,kind in [('002','hook'),('003','layup'),('005','dunk'),('008','driving-layup')]:
  q.locator('#file').set_input_files(folder/f's{n}.webm')
  expect(q.locator('#analyze')).to_be_enabled(timeout=15000)
  expect(q.locator('#shotType')).to_have_value('unconfirmed')
  q.locator('#analyze').click();expect(q.locator('#analyze')).to_be_enabled(timeout=180000)
  def retrieve():
   with q.expect_download() as d:q.locator('#export').click()
   return json.loads(d.value.path().read_text())
  unknown=retrieve()
  assert unknown['shotScope']=='unconfirmed' and unknown['score'] is None
  assert all(s['score'] is None and not s['tips'] for s in unknown['shots'])
  q.locator('#shotType').select_option('other');other=retrieve()
  assert other['shotScope']=='other' and other['score'] is None
  assert all(s['score'] is None and not s['tips'] and all(m['score'] is None for m in s['metrics']) for s in other['shots'])
  assert unknown['series']==other['series']
  print('PASS',kind,'observed candidates',len(other['shots']),'coverage',round(other['coverage'],3),'grade withheld unconfirmed and other',flush=True)
 b.close()
