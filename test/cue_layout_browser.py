"""Fresh current build: automatic hand helper, explicit cue, responsive corner placement."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright,expect
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5192')
sample=Path(__file__).resolve().parents[1]/'public/samples/dribble-shot-hd.webm'
out=Path('test-results')
out.mkdir(exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('SHOTGRADE_CHROME'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1440,'height':900})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base)
    page.locator('#shotType').select_option('jump');page.locator('#file').set_input_files(sample)
    expect(page.locator('#filmGrade')).to_be_visible(timeout=180000)
    expect(page.locator('#cueHint')).to_be_visible()
    expect(page.locator('#filmCue')).to_be_hidden()
    page.locator('#cueHint').click()
    expect(page.locator('#side')).to_be_focused()
    page.locator('#side').select_option('right')
    expect(page.locator('#cueJump')).to_be_visible()
    page.locator('#cueJump').click()
    expect(page.locator('#filmCue')).to_be_visible()
    page.screenshot(path=out/'cue-desktop-latest.png')
    page.set_viewport_size({'width':390,'height':844})
    page.wait_for_timeout(300)
    expect(page.locator('#filmCue')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert page.locator('#filmCue').evaluate('el=>el.getBoundingClientRect().width>=110')
    assert page.locator('#filmCue').evaluate("""el=>{const r=el.getBoundingClientRect(),s=document.querySelector('#stage').getBoundingClientRect();return r.left>=s.left-1&&r.right<=s.right+1&&r.top>=s.top-1&&r.bottom<=s.bottom+1}""")
    page.screenshot(path=out/'cue-mobile-latest.png',full_page=True)
    assert not errors,errors
    print('PASS current cue hand confirmation, explicit evidence card, desktop-to-mobile layout and bounds')
    b.close()
