"""Time range UI, selected-range inference and absolute source timestamps.
Optional synthetic composite fixture: black prefix + licensed S1 + black suffix.
"""
import os,json,csv
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5178')
out=Path('test-results');out.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1440,'height':1080},accept_downloads=True)
    page.goto(base);page.locator('#settings').evaluate('(e)=>e.open=true');page.locator('#reportDetails').evaluate('(e)=>e.open=true')
    page.locator('#quickAuto').uncheck()
    def load(path):
        page.locator('#file').set_input_files(str(path));expect(page.locator('#rangeControls')).to_be_visible(timeout=15000)
        expect(page.locator('#analyze')).to_be_enabled();page.locator('#shotType').select_option('jump')
    def apply(s,e):
        page.locator('#rangeStart').fill(str(s));page.locator('#rangeEnd').fill(str(e));page.locator('#applyRange').click()
    def scan(name):
        page.locator('#shotType').select_option('jump');page.locator('#analyze').click();expect(page.locator('#rangeStart')).to_be_disabled();expect(page.locator('#applyRange')).to_be_disabled();expect(page.locator('#analyze')).to_be_enabled(timeout=180000)
        with page.expect_download() as d:page.locator('#export').click()
        d.value.save_as(str(out/(name+'.json')))
        r=json.loads((out/(name+'.json')).read_text())
        print(name,r['analysisRange'],r['frames'],r['coverage'],r.get('score'),r.get('scene'))
        return r
    def seek(t):
        page.locator('#scrub').evaluate('(el,t)=>{el.value=t;el.dispatchEvent(new Event("input",{bubbles:true}))}',t)
        page.wait_for_function('!document.querySelector("#video").seeking')
    composite=Path('/tmp/shotgrade-range-composite.webm')
    if composite.exists():
        load(composite)
        page.locator('#cropNumbers summary').click()
        for key,val in zip(['Left','Top','Right','Bottom'],[35,20,65,90]):page.locator('#crop'+key).fill(str(val))
        page.locator('#applyCropBounds').click()
        apply(4,1);expect(page.locator('#status')).to_contain_text('end after start')
        seek(1.5);page.locator('#markStart').click();expect(page.locator('#rangeStart')).to_have_value('1.5')
        seek(5.3);page.locator('#markEnd').click();expect(page.locator('#rangeEnd')).to_have_value('5.3')
        page.locator('#applyRange').click();expect(page.locator('#rangeState')).to_contain_text('1.50s – 5.30s')
        r=scan('selected-range')
        assert r['analysisRange']=={'start':1.5,'end':5.3}
        assert r['frames']==57 and len(r['shots'])==1 and r['score'] is not None,r
        assert all(1.5<=x['t']<5.3 for x in r['series'])
        assert 3.5<r['shots'][0]['releaseTime']<4.0
        assert r['sourceDuration']>6
        with page.expect_download() as d:page.locator('#exportCsv').click()
        d.value.save_as(str(out/'selected-range.csv'))
        row=next(csv.DictReader((out/'selected-range.csv').open()))
        assert float(row['range_start_s'])==1.5 and float(row['range_end_s'])==5.3
        page.locator('#shots button').first.click()
        expect(page.locator('#rangeState')).to_contain_text('1.50s – 5.30s')
        page.screenshot(path=str(out/'selected-range.png'),full_page=True)
        seek(0);page.locator('#manual').click();expect(page.locator('#status')).to_contain_text('inside the analyzed range')
        page.locator('#analyze').click()
        expect(page.locator('#export')).to_be_disabled();expect(page.locator('#applyRange')).to_be_disabled()
        page.locator('#chart').click()
        page.locator('#cancel').click();expect(page.locator('#analyze')).to_be_enabled(timeout=30000)
        expect(page.locator('#applyRange')).to_be_enabled()
        page.locator('#clearRange').click();expect(page.locator('#export')).to_be_disabled()
        print('PASS actual range-limited inference, source timestamp, CSV/JSON and stale-report reset')
    else: print('SKIP composite fixture not available')
    longclip=Path('/tmp/shotgrade-long-black.webm')
    if longclip.exists():
        load(longclip);expect(page.locator('#rangeState')).to_contain_text('0.00s – 60.00s')
        apply(0,61);expect(page.locator('#status')).to_contain_text('no more than 60')
        apply(62,64);r=scan('long-source-range')
        assert r['analysisRange']=={'start':62,'end':64};assert r['frames']==30 and r['coverage']==0 and r['score'] is None
        print('PASS source over 60 seconds accepted; only chosen 2 seconds processed')
    else:print('SKIP long clip fixture unavailable')
    browser.close()
