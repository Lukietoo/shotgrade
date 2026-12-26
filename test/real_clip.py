"""Run a user-supplied or openly licensed clip; never equate output with ground truth."""
import sys, os, json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
clip=Path(sys.argv[1]).resolve()
out=Path('test-results');out.mkdir(exist_ok=True)
with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
  page=b.new_page(viewport={'width':1440,'height':1080},accept_downloads=True)
  page.goto(os.getenv('SHOTGRADE_URL','http://127.0.0.1:5178'));page.locator('#settings').evaluate('(e)=>e.open=true');page.locator('#reportDetails').evaluate('(e)=>e.open=true')
  page.locator('#quickAuto').uncheck()
  page.locator('#file').set_input_files(str(clip));expect(page.locator('#analyze')).to_be_enabled(timeout=15000)
  if '--jump-shot' in sys.argv:page.locator('#shotType').select_option('jump')
  page.locator('#analyze').click();expect(page.locator('#analyze')).to_be_enabled(timeout=120000)
  print(page.locator('#status').inner_text(),page.locator('#coverage').inner_text())
  if page.locator('#shots button').count(): page.locator('#shots button').first.click()
  if '--ball' in sys.argv and page.locator('#ballScan').is_enabled():
    page.locator('#ballScan').click();expect(page.locator('#ballScan')).to_be_enabled(timeout=150000)
    print(page.locator('#ballReport').inner_text())
  with page.expect_download() as d:page.locator('#export').click()
  d.value.save_as(str(out/(clip.stem+'.json')))
  page.screenshot(path=str(out/(clip.stem+'.png')),full_page=True)
  report=json.loads((out/(clip.stem+'.json')).read_text());print({k:report[k] for k in ['side','frames','coverage','score','shots']})
  b.close()
