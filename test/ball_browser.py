"""Bundled real PLOS S9 high-resolution fixture (CC BY 4.0; BENCHMARKS.md).
Tests the candidate review UI and honest separation abstention. Not accuracy validation.
"""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
out=Path('test-results');out.mkdir(exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1440,'height':1080},accept_downloads=True)
    page.goto(os.getenv('SHOTGRADE_URL','http://127.0.0.1:5178'));page.locator('#settings').evaluate('(e)=>e.open=true');page.locator('#reportDetails').evaluate('(e)=>e.open=true')
    page.locator('#tryDribble').click()
    expect(page.locator('#sampleCredit')).to_contain_text('Dribble to shot (S9)',timeout=20000)
    expect(page.locator('#rangeState')).to_contain_text('2.00s – 3.80s')
    expect(page.locator('#ballReport')).to_contain_text('Partial ball track',timeout=180000)
    expect(page.locator('#ballScan')).to_be_enabled(timeout=180000)
    expect(page.locator('#shots button')).to_have_count(1)
    with page.expect_download() as d:page.locator('#export').click()
    d.value.save_as(str(out/'s9-partial-track.json'))
    report=json.loads((out/'s9-partial-track.json').read_text());ball=report['shots'][0]['ball']
    assert report['sampleInfo']['id']=='s9' and report['sampleInfo']['license']=='CC BY 4.0'
    assert report['analysisRange']=={'start':2,'end':3.8} and report['crop']=={'x':.2,'y':.25,'w':.45,'h':.74}
    assert ball['observations']>=2 and ball['releaseBracket'] is None and ball['diagnostics']['wristFocus']>0
    assert ball['diagnostics']['modelDetections']==ball['diagnostics']['rejectedBoxes']+ball['diagnostics']['rawBoxes']
    expect(page.locator('.ball-observations button')).to_have_count(ball['observations'])
    page.locator('.ball-observations button').first.click()
    page.wait_for_function('!document.querySelector("#video").seeking')
    assert abs(float(page.locator('#scrub').input_value())-ball['track'][0]['t'])<.03
    print('PASS one-click licensed S9 real partial detections, no release bracket, observation review',ball['observations'],ball['diagnostics'])
    page.screenshot(path=str(out/'s9-ball-review.png'),full_page=True)
    with page.expect_download() as d:page.locator('#exportReport').click()
    d.value.save_as(str(out/'s9-session-report.html'))
    content=(out/'s9-session-report.html').read_text()
    assert 'Dribble to shot (S9)' in content and 'CC BY 4.0' in content and f"{ball['observations']} associated candidate observations" in content and 'no reliable release bracket' in content
    report_page=b.new_page(viewport={'width':1100,'height':850})
    report_page.goto((out/'s9-session-report.html').resolve().as_uri())
    expect(report_page.locator('h1')).to_have_text('Session review')
    report_page.emulate_media(media='print');report_page.pdf(path=str(out/'s9-session-print-test.pdf'),format='A4',print_background=True)
    print('PASS printable offline S9 report and attribution')
    b.close()
