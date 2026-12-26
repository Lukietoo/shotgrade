"""Optional licensed Mixkit wide side-view clip, horizontally flipped for left-shooter layout.
See BENCHMARKS.md for original source, edits and license. Not the intended user's video or validated coaching data.
"""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
path=Path('/tmp/shotgrade-landscape-left.webm')
if not path.exists():print('SKIP optional landscape holdout');raise SystemExit(0)
out=Path('test-results');out.mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1440,'height':1080},accept_downloads=True)
 page.goto(os.getenv('SHOTGRADE_URL','http://127.0.0.1:5178'));page.locator('#settings').evaluate('(e)=>e.open=true');page.locator('#reportDetails').evaluate('(e)=>e.open=true');page.locator('#quickAuto').uncheck()
 page.locator('#file').set_input_files(str(path));expect(page.locator('#analyze')).to_be_enabled(timeout=15000);page.locator('#shotType').select_option('jump')
 page.locator('#cropNumbers summary').click()
 for k,v in zip(['Left','Top','Right','Bottom'],[13,25,43,99]):page.locator('#crop'+k).fill(str(v))
 page.locator('#applyCropBounds').click();page.locator('#rangeStart').fill('3.7');page.locator('#rangeEnd').fill('6.4');page.locator('#applyRange').click();page.locator('#shotType').select_option('jump')
 page.locator('#analyze').click();expect(page.locator('#analyze')).to_be_enabled(timeout=180000)
 with page.expect_download() as d:page.locator('#export').click()
 d.value.save_as(str(out/'landscape-holdout-final.json'));r=json.loads((out/'landscape-holdout-final.json').read_text())
 assert len(r['shots'])==1 and r['score'] is None
 assert r['shots'][0]['metricCoverage']['measured']==3 and r['shots'][0]['scoreWithheldReason']
 expect(page.locator('#metricCoverage')).to_contain_text('grade withheld')
 expect(page.locator('#sceneWarning')).to_contain_text('Low usable selected-arm range coverage')
 print('PASS landscape left-shooter holdout detects one pose candidate but withholds partial grade',r['coverage'],r['shots'][0]['metricCoverage'])
 page.screenshot(path=str(out/'landscape-holdout-final.png'),full_page=True)
 b.close()
