"""Licensed S1: manual extension marks refer to actual paused sampled evidence."""
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

base = os.getenv('SHOTGRADE_URL', 'http://127.0.0.1:5178')

def seek(page, t):
    page.locator('#scrub').evaluate('(el,t)=>{el.value=t;el.dispatchEvent(new Event("input",{bubbles:true}))}', t)
    page.wait_for_function('!document.querySelector("#video").seeking && document.querySelector("#video").readyState>=2')

def report(page, directory):
    page.locator('#reportDetails').evaluate('(el)=>el.open=true')
    with page.expect_download() as d:
        page.locator('#export').click()
    path = Path(directory) / 'report.json'
    d.value.save_as(str(path))
    return json.loads(path.read_text())

with sync_playwright() as p, TemporaryDirectory() as directory:
    browser = p.chromium.launch(
        executable_path=os.getenv('SHOTGRADE_CHROME') or None,
        headless=True,
        args=['--no-sandbox', '--disable-dev-shm-usage'],
    )
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(base)
    page.locator('#realSample').click()
    expect(page.locator('#releaseToggle')).to_be_enabled(timeout=180000)
    original = report(page, directory)
    shot = original['shots'][0]
    assert shot['score'] is not None, original

    page.locator('#releaseToggle').click()
    seek(page, shot['releaseTime'])
    page.locator('#markContact').click()
    original = report(page, directory)
    assert original['shots'][0]['visualRelease']['source'] == 'user-marked-visual'
    manual = page.locator('#manual')

    # No earlier set evidence at the first frame. Do not destroy the existing
    # analysis or user observation when the requested manual estimate fails.
    seek(page, 0)
    manual.click()
    expect(page.locator('#status')).to_contain_text('Previous review retained.')
    assert report(page, directory) == original

    seek(page, shot['releaseTime'])
    page.locator('#play').click()
    expect(manual).to_be_disabled()
    page.locator('#play').click()
    expect(manual).to_be_enabled()

    target = shot['releaseTime'] + .02
    # Browser seek must disable marking immediately, before the frame is decoded.
    assert page.locator('#scrub').evaluate('''(el,t)=>{
      el.value=t;el.dispatchEvent(new Event("input",{bubbles:true}));
      return document.querySelector("#video").seeking && document.querySelector("#manual").disabled;
    }''', target)
    page.wait_for_function('!document.querySelector("#video").seeking && document.querySelector("#video").readyState>=2')
    manual.click()
    expect(page.locator('#status')).to_contain_text('Manual arm extension at')
    page.wait_for_function('!document.querySelector("#video").seeking')
    after = report(page, directory)
    assert after['manualMode'] and after['shots'][0]['manual']
    actual = after['shots'][0]['releaseTime']
    assert abs(actual - shot['releaseTime']) < .001, (actual, target)
    observed = page.locator('#video').evaluate('(v)=>v.currentTime')
    assert abs(observed - actual) < .01, (observed, actual)
    assert after['shots'][0]['visualRelease'] == original['shots'][0]['visualRelease']
    page.locator('#restoreAuto').click()
    restored = report(page, directory)
    assert restored['shots'][0]['visualRelease'] == original['shots'][0]['visualRelease']
    assert not errors, errors
    print('PASS: real licensed pose inference; failed mark retains review and user mark; playing/seeking guards; successful mark jumps to actual sampled timestamp', actual)
    browser.close()
