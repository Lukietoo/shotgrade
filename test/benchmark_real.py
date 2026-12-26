"""Run an authorized/licensed independent video fixture with optional manually chosen ROI.
No output is ground truth; report video provenance and visual labels separately.
"""
import argparse, json, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ap=argparse.ArgumentParser()
ap.add_argument('clip')
ap.add_argument('--crop',nargs=4,type=float,metavar=('LEFT','TOP','RIGHT','BOTTOM'))
ap.add_argument('--ball',action='store_true')
ap.add_argument('--shot-type',choices=['unconfirmed','jump','other'],default='unconfirmed',help='Set jump only when the clip is visually confirmed an above-head jump/set shot.')
ap.add_argument('--range',nargs=2,type=float,metavar=('START','END'))
args=ap.parse_args()
clip=Path(args.clip).resolve();out=Path('test-results');out.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1440,'height':1080},accept_downloads=True)
    page.goto(os.getenv('SHOTGRADE_URL','http://127.0.0.1:5178'));page.locator('#settings').evaluate('(e)=>e.open=true');page.locator('#reportDetails').evaluate('(e)=>e.open=true')
    page.locator('#quickAuto').uncheck()
    page.locator('#file').set_input_files(str(clip));expect(page.locator('#cropControls')).to_be_visible(timeout=15000);page.locator('#shotType').select_option(args.shot_type)
    if args.crop:
        page.locator('#cropNumbers summary').click()
        for key,v in zip(['Left','Top','Right','Bottom'],args.crop):page.locator('#crop'+key).fill(str(v))
        page.locator('#applyCropBounds').click();expect(page.locator('#cropState')).to_have_text('Shooter area selected')
    if args.range:
        page.locator('#rangeStart').fill(str(args.range[0]));page.locator('#rangeEnd').fill(str(args.range[1]));page.locator('#applyRange').click();expect(page.locator('#status')).to_contain_text('Time range applied')
    page.locator('#shotType').select_option(args.shot_type);page.locator('#analyze').click();expect(page.locator('#analyze')).to_be_enabled(timeout=180000)
    print(page.locator('#status').inner_text(),page.locator('#coverage').inner_text())
    if page.locator('#shots button').count():page.locator('#shots button').first.click()
    if args.ball and page.locator('#ballScan').is_enabled():
        page.locator('#ballScan').click();expect(page.locator('#ballScan')).to_be_enabled(timeout=180000)
        print(page.locator('#ballReport').inner_text())
    with page.expect_download() as d:page.locator('#export').click()
    name=clip.stem+('-crop' if args.crop else '-full')+('-range' if args.range else '')
    d.value.save_as(str(out/(name+'.json')))
    report=json.loads((out/(name+'.json')).read_text());print({k:report.get(k) for k in ['analysisRange','sourceDuration','crop','frames','coverage','scene','score','side','shots']})
    page.screenshot(path=str(out/(name+'.png')),full_page=True)
    browser.close()
