"""Synthetic empty video for visibility abstention; actual S9 dribbling phase as real negative."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os
root=Path(__file__).resolve().parents[1]
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5187')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
 page.goto(base);page.locator('#side').select_option('right')
 page.locator('#file').set_input_files(root/'test/fixtures/empty.webm')
 expect(page.locator('#status')).to_contain_text('Not enough visible pose evidence',timeout=180000)
 expect(page.locator('#filmGrade')).to_be_hidden()
 expect(page.locator('#reviewHelp')).to_have_text('Adjust shooter area ↗')
 # The timeline is nearly full-width rather than sharing a sliver with controls.
 a=page.locator('#scrub').bounding_box();c=page.locator('.controls').bounding_box()
 assert a['width']>.85*c['width'],(a,c)
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 page.locator('#reviewHelp').tap();expect(page.locator('#settings')).to_have_attribute('open','')
 assert page.locator('#canvas').evaluate('c=>c.classList.contains("crop-editing")')
 page.locator('#editCrop').click()
 print('PASS synthetic empty visibility abstention, direct framing fix, full-width mobile timeline',a['width'],flush=True)
 page.locator('#quickAuto').uncheck()
 page.locator('#file').set_input_files(root/'public/samples/dribble-shot-hd.webm')
 expect(page.locator('#analyze')).to_be_enabled(timeout=15000)
 page.locator('#cropNumbers summary').click()
 for k,v in zip(['Left','Top','Right','Bottom'],[35,36,95,98]):page.locator('#crop'+k).fill(str(v))
 page.locator('#applyCropBounds').click()
 page.locator('#rangeStart').fill('0');page.locator('#rangeEnd').fill('2');page.locator('#applyRange').click()
 page.locator('#settings summary').first.click()
 page.locator('#analyze').click()
 expect(page.locator('#status')).to_contain_text('No shot-like motion detected',timeout=180000)
 expect(page.locator('#reviewHelp')).to_have_text('Review time range ↗')
 expect(page.locator('#filmGrade')).to_be_hidden()
 page.locator('#reviewHelp').tap();expect(page.locator('#settings')).to_have_attribute('open','')
 expect(page.locator('#rangeControls')).to_be_visible()
 print('PASS actual dribble-only negative with pose coverage offers range, not fabricated grade',flush=True)
 b.close()
