from playwright.sync_api import sync_playwright, expect
from pathlib import Path
import os, json, csv
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5178')
out=Path('test-results');out.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1440,'height':1080},accept_downloads=True)
    errors=[]
    requests=[]
    page.on('request',lambda r: requests.append(r.url))
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(base);page.locator('#settings').evaluate('(e)=>e.open=true');page.locator('#reportDetails').evaluate('(e)=>e.open=true')
    page.locator('#quickAuto').uncheck()
    expect(page.locator('h1')).to_have_text('Film review')
    page.locator('#demo').click()
    expect(page.locator('#shots button')).to_have_count(2)
    expect(page.locator('#score')).not_to_have_text('—')
    page.locator('#shots button').nth(1).click()
    expect(page.locator('#scoreTitle')).to_contain_text('Shot 2')
    expect(page.locator('#handWarning')).to_be_visible()
    page.locator('#side').select_option('right');expect(page.locator('#handWarning')).to_be_hidden()
    page.locator('#side').select_option('auto');page.locator('#shots button').nth(1).click()
    expect(page.locator('#phaseReview')).to_be_visible()
    page.locator('[data-phase="0"]').click()
    assert 3<float(page.locator('#scrub').input_value())<4.3
    page.locator('[data-phase="1"]').click()
    assert 4.3<=float(page.locator('#scrub').input_value())<=4.6
    expect(page.locator('#sessionSummary')).to_be_visible()
    expect(page.locator('#comparison')).to_be_visible()
    page.locator('#comparison summary').click()
    expect(page.locator('#comparisonTable tbody tr')).to_have_count(2)
    page.locator('[data-compare-index="0"]').click();expect(page.locator('#scoreTitle')).to_contain_text('Shot 1')
    page.locator('[data-compare-index="1"]').click();expect(page.locator('#scoreTitle')).to_contain_text('Shot 2')
    with page.expect_download() as d:page.locator('#exportReport').click()
    d.value.save_as(str(out/'synthetic-session-report.html'))
    report=(out/'synthetic-session-report.html').read_text()
    assert 'Synthetic landmark demonstration' in report and 'Shot 1' in report and 'Shot 2' in report and 'not a scientifically validated' in report
    page.locator('#comparison summary').click()
    before=float(page.locator('#scrub').input_value());page.locator('#back').click();assert float(page.locator('#scrub').input_value())<before
    page.locator('#forward').click();page.locator('#speed').select_option('.5')
    page.screenshot(path=str(out/'desktop-demo.png'),full_page=True)
    with page.expect_download() as d: page.locator('#export').click()
    assert d.value.suggested_filename=='shotgrade-report.json'
    with page.expect_download() as d: page.locator('#exportCsv').click()
    assert d.value.suggested_filename=='shotgrade-shots.csv'
    page.locator('#manual').click()
    expect(page.locator('#shots button')).to_have_count(1)
    page.locator('#restoreAuto').click()
    expect(page.locator('#shots button')).to_have_count(2)
    expect(page.locator('#restoreAuto')).to_be_hidden()
    print('PASS synthetic demo, shot selection, manual release, report export')
    mobile=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    mobile.goto(base); mobile.locator('#demo').click()
    mobile.screenshot(path=str(out/'mobile-demo.png'),full_page=True)
    assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print('PASS responsive UI, no horizontal overflow')
    for name,expected in [('pose','100%'),('empty','0%')]:
        path=Path('test/fixtures/empty.webm') if name=='empty' else Path('/tmp/shotgrade-pose.webm')
        if not path.exists(): print('SKIP missing fixture',path); continue
        page.locator('#file').set_input_files(str(path))
        expect(page.locator('#analyze')).to_be_enabled(timeout=15000)
        page.locator('#analyze').click()
        expect(page.locator('#analyze')).to_be_enabled(timeout=120000)
        print(name, 'status=',page.locator('#status').inner_text(),'coverage=',page.locator('#coverage').inner_text())
        expect(page.locator('#coverage')).to_have_text(expected)
        expect(page.locator('#score')).to_have_text('—')
        if name=='pose': page.screenshot(path=str(out/'actual-pose-smoke.png'),full_page=True)
    page.locator('#trySample').click()
    expect(page.locator('#sampleCredit')).to_be_visible(timeout=15000)
    expect(page.locator('#sampleCredit')).to_contain_text('Above-head shot (S1)')
    expect(page.locator('#score')).not_to_have_text('—',timeout=120000)
    expect(page.locator('#shots button')).to_have_count(1)
    assert int(page.locator('#coverage').inner_text().replace('%',''))>=85
    expect(page.locator('#cropState')).to_have_text('Shooter area selected')
    page.locator('#shots button').first.click()
    page.screenshot(path=str(out/'licensed-sample.png'),full_page=True)
    # This is a human-inspected visual bracket for the bundled sample, not automated ball truth.
    score_before=page.locator('#score').inner_text()
    page.locator('#releaseToggle').click()
    def seek_mark(t):
        page.locator('#scrub').evaluate('(el,t)=>{el.value=t;el.dispatchEvent(new Event("input",{bubbles:true}))}',t)
        page.wait_for_function('!document.querySelector("#video").seeking')
    seek_mark(2.13);page.locator('#markContact').click()
    seek_mark(2.20);page.locator('#markSeparation').click()
    expect(page.locator('#releaseMarks')).to_contain_text('User-marked separation bracket')
    with page.expect_download() as d:page.locator('#export').click()
    d.value.save_as(str(out/'release-review.json'))
    marked=json.loads((out/'release-review.json').read_text())['shots'][0]
    assert marked['visualRelease']['source']=='user-marked-visual'
    assert abs(marked['visualRelease']['contact']-2.13)<.03 and abs(marked['visualRelease']['separation']-2.20)<.03
    assert page.locator('#score').inner_text()==score_before
    with page.expect_download() as d:page.locator('#exportCsv').click()
    d.value.save_as(str(out/'release-review.csv'))
    row=next(csv.DictReader((out/'release-review.csv').open()))
    assert abs(float(row['user_contact_s'])-2.13)<.03 and abs(float(row['user_separation_s'])-2.20)<.03
    page.locator('#jumpContact').click();page.wait_for_function('!document.querySelector("#video").seeking')
    assert abs(float(page.locator('#scrub').input_value())-2.13)<.03
    page.locator('#clearRelease').click();expect(page.locator('#releaseMarks')).to_contain_text('Last contact: —')
    print('PASS user-observed release bracket, review, JSON/CSV export, unchanged score and clear')
    page.locator('#ballScan').click()
    expect(page.locator('#ballScan')).to_be_enabled(timeout=150000)
    expect(page.locator('#ballReport')).to_be_visible()
    expect(page.locator('#ballReport')).to_contain_text('Multi-scale scan')
    with page.expect_download() as d:page.locator('#export').click()
    d.value.save_as(str(out/'ball-diagnostics.json'))
    diag=json.loads((out/'ball-diagnostics.json').read_text())['shots'][0]['ball']['diagnostics']
    assert diag['regionsScanned']>0 and diag['modelDetections']==diag['rawBoxes']+diag['rejectedBoxes'] and diag['uniqueBoxes']<=diag['rawBoxes']
    print('Ball tracking result:',page.locator('#ballReport').inner_text())
    page.screenshot(path=str(out/'ball-sample.png'),full_page=True)
    assert all(u.startswith(base) or u.startswith('blob:') or u.startswith('data:') for u in requests),requests
    print('PASS licensed real basketball sample: one candidate, visible body, no external requests')
    page.locator('#file').set_input_files({'name':'bad.mp4','mimeType':'video/mp4','buffer':b'not valid video'})
    expect(page.locator('#status')).to_contain_text('Unsupported video codec',timeout=15000)
    expect(page.locator('#status')).to_contain_text('Previous film and review retained')
    expect(page.locator('#analyze')).to_be_enabled()
    page.locator('#realSample').click()
    expect(page.locator('#cancel')).to_be_visible(timeout=15000)
    page.locator('#cancel').click()
    expect(page.locator('#status')).to_contain_text('Analysis cancelled.',timeout=30000)
    expect(page.locator('#analyze')).to_be_enabled()
    print('PASS corrupted input and cancellation recovery')
    assert not errors,errors
    browser.close()
