"""Exercise actual inference through the crop UI; optional multi-person clip is sourced in HANDOFF."""
import os, json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5178')
out=Path('test-results');out.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1440,'height':1080},accept_downloads=True)
    page.goto(base);page.locator('#settings').evaluate('(e)=>e.open=true');page.locator('#reportDetails').evaluate('(e)=>e.open=true')
    page.locator('#quickAuto').uncheck()
    def analyze():
        page.locator('#analyze').click();expect(page.locator('#analyze')).to_be_enabled(timeout=180000)
        print('result:',page.locator('#status').inner_text(),'coverage:',page.locator('#coverage').inner_text())
        with page.expect_download() as d:page.locator('#export').click()
        d.value.save_as(str(out/'crop-report.json'))
        return json.loads((out/'crop-report.json').read_text())
    page.locator('#shotType').select_option('jump');page.locator('#file').set_input_files('public/samples/above-head-shot.webm')
    expect(page.locator('#cropControls')).to_be_visible(timeout=15000)
    page.locator('#editCrop').click()
    page.locator("#canvas").scroll_into_view_if_needed()
    box=page.locator('#canvas').bounding_box()
    page.mouse.move(box['x']+box['width']*.35,box['y']+box['height']*.2)
    page.mouse.down()
    page.mouse.move(box['x']+box['width']*.65,box['y']+box['height']*.90,steps=10)
    page.mouse.up()
    expect(page.locator('#cropState')).to_have_text('Shooter area selected')
    report=analyze()
    print('crop report:',report['crop'],report['scene'],len(report['shots']),report['score'])
    assert .25<report['crop']['w']<.35
    assert not report['scene']['blocked']
    assert len(report['shots'])==1 and report['score'] is not None,report
    page.locator('#shots button').first.click()
    page.screenshot(path=str(out/'cropped-sample.png'),full_page=True)
    page.locator('#clearCrop').click()
    expect(page.locator('#score')).to_have_text('—')
    expect(page.locator('#export')).to_be_disabled()
    expect(page.locator('#cropState')).to_have_text('Full frame')
    page.locator('#cropNumbers summary').click()
    page.locator('#cropLeft').fill('80');page.locator('#cropRight').fill('20')
    page.locator('#applyCropBounds').click()
    expect(page.locator('#status')).to_contain_text('Crop bounds must be')
    page.locator('#cropLeft').fill('35');page.locator('#cropRight').fill('65')
    page.locator('#cropTop').fill('20');page.locator('#cropBottom').fill('90')
    page.locator('#applyCropBounds').click()
    expect(page.locator('#cropState')).to_have_text('Shooter area selected')
    print('PASS drag crop, remapped actual inference, clear stale grades, keyboard bounds validation')
    fixture=Path('/tmp/shotgrade-kobe.webm')
    if fixture.exists():
        page.locator('#file').set_input_files(str(fixture));expect(page.locator('#cropState')).to_have_text('Full frame')
        page.locator('#shotType').select_option('jump');report=analyze();print('crowd result:',report['scene'],len(report['shots']),report['score'])
        (out/'crowd-report.json').write_text(json.dumps(report,indent=2))
        assert report['scene']['blocked'] and report['scene']['ambiguousFrames']>=3,report
        expect(page.locator('#sceneWarning')).to_be_visible();expect(page.locator('#manual')).to_be_disabled()
        expect(page.locator('#score')).to_have_text('—')
        page.screenshot(path=str(out/'crowd-abstention.png'),full_page=True)
        print('PASS actual crowded clip refuses ambiguous grade')
    browser.close()
