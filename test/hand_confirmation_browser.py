"""Real licensed S1: confirming the estimated hand must retain observations attached to unchanged pose evidence."""
import os, json
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5192')
def seek(page,t):
    page.locator('#scrub').evaluate('(el,t)=>{el.value=t;el.dispatchEvent(new Event("input",{bubbles:true}))}',t)
    page.wait_for_function('!document.querySelector("#video").seeking && document.querySelector("#video").readyState>=2')
def report(page, directory):
    page.locator('#reportDetails').evaluate('(el)=>el.open=true')
    with page.expect_download() as d:
        page.locator('#export').click()
    path=Path(directory)/'report.json'
    d.value.save_as(str(path))
    return json.loads(path.read_text())
with sync_playwright() as p, TemporaryDirectory() as directory:
    b=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,accept_downloads=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base)
    page.locator('#realSample').tap()
    expect(page.locator('#releaseToggle')).to_be_enabled(timeout=180000)
    page.locator('#releaseToggle').tap()
    seek(page,2.13)
    page.locator('#markContact').tap()
    seek(page,2.20)
    page.locator('#markSeparation').tap()
    expect(page.locator('#releaseMarks')).to_contain_text('2.13s–2.20s')
    before=report(page,directory)
    print('before:',before['side'],before['shots'][0]['releaseTime'],page.locator('#releaseMarks').text_content(),flush=True)
    page.locator('#side').select_option(before['side'])
    after=report(page,directory)
    print('after:',after['side'],after['shots'][0]['releaseTime'],page.locator('#releaseMarks').text_content(),flush=True)
    assert after['shots'][0]['visualRelease']==before['shots'][0]['visualRelease']
    expect(page.locator('#releaseMarks')).to_contain_text('2.13s–2.20s')
    assert after['shots'][0]['releaseTime']==before['shots'][0]['releaseTime']
    assert after['handSelection']['mode']=='user-selected'
    # A same-hand manual extension estimate also retains its exact evidence
    # when returning to the automatic hand setting.
    seek(page,after['shots'][0]['releaseTime'])
    page.locator('#manual').click()
    manual=report(page,directory)
    assert manual['manualMode']
    seek(page,2.13)
    page.locator('#markContact').tap()
    marked=report(page,directory)
    page.locator('#side').select_option('auto')
    manual_after=report(page,directory)
    assert manual_after['manualMode']
    assert manual_after['shots'][0]['visualRelease']==marked['shots'][0]['visualRelease']
    # Switching to the other arm must not carry annotations over.
    page.locator('#side').select_option('left' if before['side']=='right' else 'right')
    different=report(page,directory)
    assert different['side']!=before['side']
    assert all('visualRelease' not in s for s in different['shots'])
    assert not errors,errors
    print('PASS real licensed S1: mobile-width hand confirmation preserves same-shot observations and JSON evidence')
    b.close()
