"""Real negative and independent short street-shot regression. Not a coaching accuracy test."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
out=Path('test-results');out.mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1440,'height':1080},accept_downloads=True)
 page.goto(os.getenv('SHOTGRADE_URL','http://127.0.0.1:5178'));page.locator('#settings').evaluate('(e)=>e.open=true');page.locator('#reportDetails').evaluate('(e)=>e.open=true');page.locator('#quickAuto').uncheck()
 def load(path):
  page.locator('#file').set_input_files(str(path));expect(page.locator('#analyze')).to_be_enabled(timeout=15000);page.locator('#shotType').select_option('jump')
 def run(name):
  page.locator('#analyze').click();expect(page.locator('#analyze')).to_be_enabled(timeout=180000)
  with page.expect_download() as d:page.locator('#export').click()
  d.value.save_as(str(out/(name+'.json')));return json.loads((out/(name+'.json')).read_text())
 load('public/samples/dribble-shot-hd.webm')
 page.locator('#cropNumbers summary').click()
 for k,v in zip(['Left','Top','Right','Bottom'],[35,36,95,98]):page.locator('#crop'+k).fill(str(v))
 page.locator('#applyCropBounds').click();page.locator('#rangeStart').fill('0');page.locator('#rangeEnd').fill('2');page.locator('#applyRange').click()
 r=run('holdout-dribble-negative')
 assert r['coverage']>=.85 and not r['scene']['blocked'] and r['score'] is None and not r['shots']
 print('PASS actual dribble-only motion without shot abstains at good coverage')
 street=Path('/tmp/shotgrade-street.webm')
 if street.exists():
  load(street);r=run('holdout-street')
  assert len(r['shots'])==1 and r['shots'][0]['metricCoverage']['measured']==4
  s=r['shots'][0];assert s['followThroughEvidence']=='truncated' and s['metrics'][-1]['score'] is None
  expect(page.locator('#metricCoverage')).to_contain_text('4 of 5 metrics graded')
  assert s['metrics'][2]['evidence']['samples']>=3 and s['metrics'][2]['evidence']['extensionSamples']>=2
  print('PASS independent real street shot, partial measurement label and truncated hold abstention')
 else:print('SKIP optional CC0 street shot source')
 b.close()
