"""Actual licensed S9 upload and cancellation/failure of reanalysis.
No fabricated pose/ball analysis; deliberate browser routing failure only for recovery test.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os,json
root=Path(__file__).resolve().parents[1]
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5187')
def export(page):
    page.locator('#reportDetails').evaluate('(e)=>e.open=true')
    with page.expect_download() as d:page.locator('#export').click()
    result=json.loads(d.value.path().read_text())
    page.locator('#reportDetails').evaluate('(e)=>e.open=false')
    page.evaluate('window.scrollTo(0,0)')
    return result
def t(page):return page.locator('#video').evaluate('(v)=>v.currentTime')
def visible_time(page):return float(page.locator('#scrub').input_value())
def assert_restored(page,expected,report):
    expect(page.locator('#analyze')).to_be_enabled(timeout=20000)
    expect(page.locator('#filmGrade')).to_be_visible()
    page.wait_for_function('!document.querySelector("#video").seeking')
    assert abs(t(page)-expected)<.012,(t(page),expected)
    assert abs(visible_time(page)-expected)<.021,(visible_time(page),expected)
    expect(page.locator('#filmCue')).to_be_visible()
    assert abs(float(page.locator('#filmCue').get_attribute('data-time'))-expected)<.034
    expect(page.locator('#filmZoom')).to_have_value('shooter')
    assert export(page)==report,'prior analysis or manual evidence changed'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1400,'height':900},accept_downloads=True)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base)
    page.locator('#side').select_option('right');page.locator('#shotType').select_option('jump')
    page.locator('#file').set_input_files(root/'public/samples/dribble-shot-hd.webm')
    expect(page.locator('#filmGrade')).to_be_visible(timeout=180000)
    expect(page.locator('#cueJump')).to_be_visible()
    page.locator('#filmZoom').select_option('shooter')
    page.locator('#cueJump').click()
    expect(page.locator('#filmCue')).to_be_visible()
    page.wait_for_function('!document.querySelector("#video").seeking')
    expected=t(page)
    before=export(page)
    expect(page.locator('#filmGradeLabel')).to_have_text('2D form estimate')
    page.locator('#analyze').click()
    expect(page.locator('#status')).to_contain_text('Analyzing frames',timeout=180000)
    page.wait_for_function('(t)=>Math.abs(document.querySelector("#video").currentTime-t)>0.4',arg=expected)
    expect(page.locator('#filmCue')).to_be_hidden()
    page.locator('#cancel').click()
    expect(page.locator('#status')).to_contain_text('Previous review restored',timeout=20000)
    assert_restored(page,expected,before)
    print('PASS cancelled real pose reanalysis returned exact review time, cue, zoom and evidence',flush=True)
    page.locator('#ballScan').click()
    expect(page.locator('#status')).to_contain_text('Tracking sports ball',timeout=180000)
    page.locator('#cancel').click()
    expect(page.locator('#status')).to_contain_text('Previous review restored',timeout=20000)
    assert_restored(page,expected,before)
    print('PASS cancelled ball scan retained previous exact review',flush=True)
    # Deliberate local asset request failure after earlier successful inference.
    page.route('**/models/pose_landmarker_lite.task',lambda r:r.abort())
    page.locator('#analyze').click()
    expect(page.locator('#status')).to_contain_text('Analysis failed',timeout=30000)
    expect(page.locator('#status')).to_contain_text('Previous review restored',timeout=20000)
    assert_restored(page,expected,before)
    page.unroute('**/models/pose_landmarker_lite.task')
    print('PASS model failure retains exact review instead of stale overlays',flush=True)
    # First-run cancellation (no prior data) returns to a playable clip.
    page.locator('#file').set_input_files(root/'public/samples/above-head-shot.webm')
    expect(page.locator('#status')).to_contain_text('Analyzing frames',timeout=180000)
    page.locator('#cancel').click()
    expect(page.locator('#status')).to_contain_text('Video ready',timeout=20000)
    expect(page.locator('#filmGrade')).to_be_hidden()
    expect(page.locator('#play')).to_be_enabled()
    expect(page.locator('#analyze')).to_be_enabled()
    assert abs(t(page))<.02 and abs(visible_time(page))<.02
    assert not errors,errors
    print('PASS initial cancel returns usable original film without stale grade',flush=True)
    b.close()
