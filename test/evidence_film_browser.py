"""Real licensed native-rate H.264 low-coverage case, and bundled teaching sample.
Demonstrates evidence communication, not model/coaching accuracy or confirmed hand."""
import os,json,csv
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5187')
native=Path(os.getenv('SHOTGRADE_NATIVE_FIXTURE','/tmp/shotgrade-inputs/landscape-native.mp4'))
out=Path('test-results');out.mkdir(exist_ok=True)
def download(page,selector):
    with page.expect_download() as d:page.locator(selector).click()
    return Path(d.value.path()).read_text()
def report(page):
    page.locator('#reportDetails').evaluate('e=>e.open=true')
    return json.loads(download(page,'#export'))
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    for label,width,height in [('desktop',1440,900),('mobile',350,844)]:
        p=b.new_page(viewport={'width':width,'height':height},accept_downloads=True,is_mobile=label=='mobile',has_touch=label=='mobile')
        errors=[];requests=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:requests.append(r.url))
        p.goto(base)
        p.locator('#side').select_option('right')
        p.locator('#realSample').click()
        expect(p.locator('#filmGrade')).to_be_visible(timeout=180000)
        expect(p.locator('#filmGradeLabel')).to_have_text('2D form estimate')
        expect(p.locator('#filmGradeEvidence')).to_be_hidden()
        assert not p.locator('#filmGrade').evaluate("e=>e.classList.contains('limited-evidence')")
        high=report(p)
        assert high['shots'][0]['score'] is not None and not high['shots'][0]['evidenceAssessment']['limited']
        assert high['shots'][0]['evidenceAssessment']['selectedArm']=='right'
        assert 'not model accuracy' in high['coverageDefinition'] and 'all sampled assessment-window frames' in high['coverageDefinition']
        assert high['session']['limitedEstimates']==0
        if native.exists():
            p.locator('#settings').evaluate('e=>e.open=true');p.locator('#quickAuto').uncheck()
            p.locator('#file').set_input_files(str(native))
            expect(p.locator('#status')).to_contain_text('Video ready',timeout=16000)
            p.locator('#cropNumbers summary').click()
            for key,val in zip(['Left','Top','Right','Bottom'],[57,25,87,99]):p.locator('#crop'+key).fill(str(val))
            p.locator('#applyCropBounds').click()
            p.locator('#rangeStart').fill('3.7');p.locator('#rangeEnd').fill('6.4');p.locator('#applyRange').click()
            p.locator('#shotType').select_option('jump');p.locator('#analyze').click()
            expect(p.locator('#analyze')).to_be_enabled(timeout=180000)
            expect(p.locator('#filmGradeLabel')).to_have_text('Limited 2D estimate')
            expect(p.locator('#filmGradeEvidence')).to_be_visible()
            expect(p.locator('#status')).to_contain_text('usable right-arm range frames')
            expect(p.locator('#status')).to_contain_text('evidence is not accuracy')
            expect(p.locator('#reviewHelp')).to_have_text('Adjust shooter area ↗')
            r=report(p);s=r['shots'][0];assessment=s['evidenceAssessment']
            assert s['score'] is not None and r['coverage']<.65 and assessment['limited']
            assert r['session']['limitedEstimates']>=1
            assert assessment['selectedArm']=='right' and assessment['rangeCoverage']==r['coverage']
            assert assessment['shotWindowCoverage']==s['localCoverage']
            assert 'low-range-coverage' in assessment['reasons']
            assert str(round(100*r['coverage']))+'% range' in p.locator('#filmGradeEvidence').inner_text()
            assert str(round(100*s['localCoverage']))+'% shot' in p.locator('#filmGradeEvidence').inner_text()
            expect(p.locator('#coverageLabel')).to_have_text('Right-arm range coverage')
            expect(p.locator('#estimateWarning')).to_contain_text('not accuracy')
            row=next(csv.DictReader(download(p,'#exportCsv').splitlines()))
            assert float(row['selected_arm_range_coverage'])==r['coverage'] and float(row['shot_window_coverage'])==s['localCoverage']
            assert row['limited_estimate']=='true' and 'low-range-coverage' in row['evidence_limitations']
            h=download(p,'#exportReport')
            assert 'Limited 2D estimate:' in h and 'includes limited estimates' in h and 'Selected-arm range coverage' in h and 'not model accuracy' in h
            p.locator('#reportDetails').evaluate('e=>e.open=false');p.locator('#settings').evaluate('e=>e.open=false')
            p.evaluate('window.scrollTo(0,0)')
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
            p.screenshot(path=str(out/f'limited-evidence-{label}.png'),full_page=True)
            p.locator('#shotType').select_option('other')
            expect(p.locator('#filmGradeValue')).to_have_text('No grade');expect(p.locator('#filmGradeEvidence')).to_be_hidden()
            withheld=report(p);assert withheld['score'] is None and withheld['series']==r['series']
            assert not withheld['shots'][0]['evidenceAssessment']['limited']
            p.locator('#shotType').select_option('jump')
            again=report(p);assert again['series']==r['series'] and again['score']==r['score'] and again['shots'][0]['evidenceAssessment']==assessment
            p.locator('#side').select_option('auto')
            auto=report(p)
            if auto['shots']:
                assert auto['shots'][0]['evidenceAssessment']['selectedArm']==auto['side'] and auto['shots'][0]['evidenceAssessment']['provisionalHand']
                expect(p.locator('#coverageLabel')).to_have_text(auto['side'].capitalize()+'-arm range coverage')
            print('PASS',label,'real native H264 limited estimate',r['coverage'],s['localCoverage'],s['score'],assessment['reasons'],'scope and hand refresh, CSV/JSON/HTML, no overflow',flush=True)
        else:print('SKIP optional native fixture; bundled sample verified',label,flush=True)
        assert not errors,errors
        assert all(u.startswith(base) or u.startswith('blob:') or u.startswith('data:') for u in requests),requests
        p.close()
    b.close()
