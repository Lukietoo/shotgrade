"""Real local upload, evidence frame coaching UX and mobile layout."""
from pathlib import Path
import os,json
from playwright.sync_api import sync_playwright,expect
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5192')
sample=Path(__file__).resolve().parents[1]/'public/samples/dribble-shot-hd.webm'
out=Path('test-results')
out.mkdir(exist_ok=True)
def wait_grade(page):
    expect(page.locator('#filmGrade')).to_be_visible(timeout=180000)
    expect(page.locator('#analyze')).to_be_enabled(timeout=180000)
def assert_cue(page):
    expect(page.locator('#filmCue')).to_be_visible(timeout=10000)
    page.wait_for_function("!document.querySelector('#video').seeking")
    t=float(page.locator('#filmCue').get_attribute('data-time'))
    assert abs(page.locator('#video').evaluate('v=>v.currentTime')-t)<.04
    assert page.locator('#filmCueValue').inner_text()
    assert page.locator('#canvas').evaluate("""c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]===255&&d[i+1]===224&&d[i+2]===138&&d[i+3]>200)n++;return n>10}"""),'actual evidence highlight pixels missing'
    return t
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('SHOTGRADE_CHROME'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1440,'height':900})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base)
    page.locator('#side').select_option('right');page.locator('#shotType').select_option('jump')
    page.locator('#file').set_input_files(sample)
    wait_grade(page)
    expect(page.locator('#cueJump')).to_be_visible()
    assert not page.locator('#reportDetails').evaluate('el=>el.open')
    t1=float(page.locator('#cueJump').get_attribute('data-time'))
    page.locator('#cueJump').click()
    assert abs(assert_cue(page)-t1)<.001
    page.screenshot(path=out/'cue-desktop.png')
    if page.locator('#cueNext').is_visible():
        page.locator('#cueNext').click()
        assert abs(assert_cue(page)-t1)>.05
    page.locator('#overlay').uncheck()
    expect(page.locator('#filmCue')).to_be_hidden()
    expect(page.locator('#cueJump')).to_be_hidden()
    page.locator('#overlay').check()
    expect(page.locator('#cueJump')).to_be_visible()
    page.locator('#cueJump').click()
    assert_cue(page)
    page.locator('#scrub').fill('0')
    page.wait_for_function("!document.querySelector('#video').seeking")
    expect(page.locator('#filmCue')).to_be_hidden()
    expect(page.locator('#cueJump')).to_be_visible()
    page.locator('#side').select_option('auto')
    expect(page.locator('#cueHint')).to_be_visible()
    expect(page.locator('#cueJump')).to_be_hidden()
    expect(page.locator('#filmCue')).to_be_hidden()
    page.locator('#viewReport').click()
    expect(page.locator('#tips')).to_contain_text('Select the shooting hand')
    page.locator('#side').select_option('right')
    page.locator('#tips .tip .cue-link').first.click()
    assert_cue(page)
    page.locator('#reportDetails').evaluate('el=>el.open=false')
    page.locator('#stage').scroll_into_view_if_needed()
    assert not errors,errors
    # Range change invalidates prior observations/cues.
    page.locator('#settings').evaluate('el=>el.open=true')
    page.locator('#rangeStart').fill('0')
    page.locator('#rangeEnd').fill('1.5')
    page.locator('#applyRange').click()
    expect(page.locator('#filmCue')).to_be_hidden()
    expect(page.locator('#cueJump')).to_be_hidden()
    # Mobile real video test.
    mobile=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    mobile.goto(base)
    mobile.locator('#side').select_option('right');mobile.locator('#shotType').select_option('jump')
    mobile.locator('#file').set_input_files(sample)
    wait_grade(mobile)
    mobile.locator('#cueJump').tap()
    assert_cue(mobile)
    assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert mobile.locator('#filmCue').evaluate("el=>el.getBoundingClientRect().width<=document.querySelector('#stage').getBoundingClientRect().width")
    mobile.screenshot(path=out/'cue-mobile.png',full_page=True)
    browser.close()
    print('PASS actual S9 upload, direct cue jump, highlight pixels, cue cycling, overlay toggle, auto-hand abstention, report cue jump, range invalidation and mobile')
