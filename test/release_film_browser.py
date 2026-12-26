"""Real licensed S1: optional manual review beside video, no automated release claim."""
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
import json, os, csv
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5187')
out=Path('test-results');out.mkdir(exist_ok=True)
def seek(page,t):
    page.locator('#scrub').evaluate('(e,t)=>{e.value=t;e.dispatchEvent(new Event("input",{bubbles:true}))}',t)
    page.wait_for_function('!document.querySelector("#video").seeking && document.querySelector("#video").readyState>=2')
def export(page,filename):
    page.locator('#reportDetails').evaluate('(e)=>e.open=true')
    with page.expect_download() as d: page.locator('#export').click()
    d.value.save_as(str(out/filename))
    return json.loads((out/filename).read_text())
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    for label,width,height in [('desktop',1440,900),('mobile',350,844)]:
        page=b.new_page(viewport={'width':width,'height':height},accept_downloads=True,is_mobile=label=='mobile',has_touch=label=='mobile')
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base)
        expect(page.locator('#releaseToggle')).to_be_hidden()
        page.locator('#realSample').click()
        expect(page.locator('#releaseToggle')).to_be_enabled(timeout=180000)
        assert not page.locator('#reportDetails').evaluate('(e)=>e.open')
        expect(page.locator('#releaseReview')).to_be_hidden()
        page.locator('#releaseToggle').click()
        expect(page.locator('#releaseToggle')).to_have_attribute('aria-expanded','true')
        expect(page.locator('#releaseReview')).to_be_visible()
        expect(page.locator('#releaseReview')).to_contain_text('not native video frames')
        expect(page.locator('#back')).to_have_text('−0.07s')
        expect(page.locator('#forward')).to_have_text('+0.07s')
        assert page.locator('#releaseReview').evaluate("e=>!!e.closest('.film')")
        score=page.locator('#filmGradeValue').inner_text()
        # User-observed timeline marks in known sample; not model-detected release.
        seek(page,2.13);page.locator('#markContact').click()
        seek(page,2.20);page.locator('#markSeparation').click()
        expect(page.locator('#releaseMarks')).to_contain_text('User-marked separation bracket: 2.13s–2.20s')
        assert page.locator('#filmGradeValue').inner_text()==score
        assert not page.locator('#reportDetails').evaluate('(e)=>e.open')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.locator('#scrub').bounding_box()['width'] >= 275 if width==350 else page.locator('#scrub').bounding_box()['width']>=300
        page.locator('#releaseReview').scroll_into_view_if_needed()
        page.screenshot(path=str(out/f'release-film-{label}.png'),full_page=True)
        page.locator('#jumpContact').click()
        page.wait_for_function('!document.querySelector("#video").seeking')
        assert abs(float(page.locator('#scrub').input_value())-2.13)<.03
        page.locator('#play').click();expect(page.locator('#markContact')).to_be_disabled()
        page.locator('#play').click();expect(page.locator('#markContact')).to_be_enabled()
        page.locator('#releaseToggle').click();expect(page.locator('#releaseReview')).to_be_hidden()
        data=export(page,f'release-film-{label}.json')
        ann=data['shots'][0]['visualRelease']
        assert ann=={'contact':2.13,'separation':2.2,'source':'user-marked-visual'},ann
        assert data['shots'][0]['score'] is not None
        expect(page.locator('#reportReleaseMarks')).to_contain_text('User-marked separation bracket')
        page.locator('#openReleaseFromReport').click()
        expect(page.locator('#releaseReview')).to_be_visible()
        # Changing scope does not upgrade user observation or restore a grade.
        page.locator('#shotType').select_option('other')
        expect(page.locator('#filmGradeValue')).to_have_text('No grade')
        data=export(page,f'release-film-{label}-other.json')
        assert data['shots'][0]['score'] is None and data['shots'][0]['visualRelease']==ann
        page.locator('#clearRelease').click()
        expect(page.locator('#releaseMarks')).to_contain_text('Last contact: —')
        data=export(page,f'release-film-{label}-cleared.json')
        assert 'visualRelease' not in data['shots'][0]
        # Real source/range invalidation clears the panel, not just its content.
        page.locator('#settings').evaluate('(e)=>e.open=true')
        page.locator('#clearCrop').click()
        expect(page.locator('#releaseToggle')).to_be_hidden()
        expect(page.locator('#releaseReview')).to_be_hidden()
        assert not errors,errors
        print('PASS',label,'film-local marks, unchanged grade, playback lock, report entry, scope no-grade, clear/crop invalidation')
        page.close()
    b.close()
