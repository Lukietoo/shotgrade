"""Actual S1 workflow plus rejected staged videos; optional native-rate H264 stock fixture.
All external footage is licensed test-only; no coaching/release validation."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
out=Path('test-results');out.mkdir(exist_ok=True)
base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5187')
audio=Path(os.getenv('SHOTGRADE_AUDIO_FIXTURE','/tmp/shotgrade-inputs/audio-only.mp4'))
native=Path(os.getenv('SHOTGRADE_NATIVE_FIXTURE','/tmp/shotgrade-inputs/landscape-native.mp4'))
def report(page):
    page.locator('#reportDetails').evaluate('(e)=>e.open=true')
    with page.expect_download() as d:page.locator('#export').click()
    data=json.loads(Path(d.value.path()).read_text())
    page.locator('#reportDetails').evaluate('(e)=>e.open=false')
    return data
def upload_bad(page,fixture,reason):
    page.locator('#file').set_input_files(fixture)
    expect(page.locator('#status')).to_contain_text(reason,timeout=16000)
    expect(page.locator('#replace')).to_be_enabled()
    assert page.locator('#stage video').count()==1
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    p=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
    errors=[];requests=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:requests.append(r.url))
    p.goto(base);p.evaluate("""()=>{window.revoked=[];const f=URL.revokeObjectURL.bind(URL);URL.revokeObjectURL=u=>{window.revoked.push(u);return f(u)}}""")
    p.locator('#shotType').select_option('jump')
    bad={'name':'bad.mp4','mimeType':'video/mp4','buffer':b'not a valid video'}
    upload_bad(p,bad,'Unsupported video codec')
    expect(p.locator('#shotType')).to_have_value('unconfirmed')
    expect(p.locator('#empty')).to_be_visible()
    expect(p.locator('#analyze')).to_be_disabled()
    if audio.exists():
        upload_bad(p,str(audio),'No decodable video picture')
        expect(p.locator('#empty')).to_be_visible()
    p.locator('#realSample').click()
    expect(p.locator('#filmGrade')).to_be_visible(timeout=180000)
    p.locator('#side').select_option('right')
    p.locator('#filmZoom').select_option('shooter')
    p.locator('#releaseToggle').click()
    p.locator('#scrub').evaluate('(e)=>{e.value=2.13;e.dispatchEvent(new Event("input",{bubbles:true}))}')
    p.wait_for_function('!document.querySelector("#video").seeking')
    p.locator('#markContact').click()
    before=report(p)
    assert before['shots'][0]['visualRelease']['contact']==2.13
    video_before=p.locator('#video').evaluate('v=>({src:v.currentSrc,t:v.currentTime,w:v.videoWidth,h:v.videoHeight})')
    before_grade=p.locator('#filmGradeValue').inner_text()
    for f,reason in [(bad,'Unsupported video codec')]+([(str(audio),'No decodable video picture')] if audio.exists() else []):
        upload_bad(p,f,reason)
        expect(p.locator('#status')).to_contain_text('Previous film and review retained')
        expect(p.locator('#shotType')).to_have_value('jump')
        expect(p.locator('#filmGradeValue')).to_have_text(before_grade)
        expect(p.locator('#releaseMarks')).to_contain_text('2.13s')
        assert report(p)==before
        assert p.locator('#filmZoom').input_value()=='shooter'
        assert p.locator('#video').evaluate('v=>({src:v.currentSrc,t:v.currentTime,w:v.videoWidth,h:v.videoHeight})')==video_before
        assert video_before['src'] not in p.evaluate('window.revoked')
    p.screenshot(path=str(out/'rejected-source-retained.png'),full_page=True)
    print('PASS invalid first video, audio-only rejection and previous exact report/frame/zoom/release mark/URL retained',flush=True)
    p.route('**/samples/above-head-shot.webm',lambda r:r.fulfill(status=200,content_type='video/webm',body='invalid video'))
    p.locator('#trySample').click()
    expect(p.locator('#status')).to_contain_text('Previous film and review retained',timeout=16000)
    expect(p.locator('#releaseToggle')).to_be_enabled()
    expect(p.locator('#ballScan')).to_be_enabled()
    assert report(p)==before
    p.unroute('**/samples/above-head-shot.webm')
    # Fetch failure occurs before staging; controls must recover too.
    p.route('**/samples/above-head-shot.webm',lambda r:r.fulfill(status=503,body='unavailable'))
    p.locator('#trySample').click()
    expect(p.locator('#status')).to_contain_text('Licensed sample unavailable')
    expect(p.locator('#analyze')).to_be_enabled()
    expect(p.locator('#ballScan')).to_be_enabled()
    expect(p.locator('#releaseToggle')).to_be_enabled()
    assert report(p)==before
    p.unroute('**/samples/above-head-shot.webm')
    p.locator('#settings').evaluate('e=>e.open=true');p.locator('#quickAuto').uncheck()
    p.locator('#file').set_input_files(str(native if native.exists() else root/'public/samples/dribble-shot-hd.webm'))
    expect(p.locator('#status')).to_contain_text('Video ready',timeout=16000)
    expect(p.locator('#shotType')).to_have_value('unconfirmed')
    expect(p.locator('#filmGrade')).to_be_hidden()
    expect(p.locator('#releaseToggle')).to_be_hidden()
    expect(p.locator('#sampleCredit')).to_be_hidden()
    assert p.locator('#stage video').count()==1
    assert video_before['src'] in p.evaluate('window.revoked')
    actual=p.locator('#video').evaluate('v=>({src:v.currentSrc,w:v.videoWidth,h:v.videoHeight,duration:v.duration})')
    assert actual['src']!=video_before['src'] and actual['w']>0 and actual['h']>0
    # Native stock video: accepted as H.264; actual motion candidate via focused right crop/range.
    if native.exists():
        p.locator('#cropNumbers summary').click()
        for key,val in zip(['Left','Top','Right','Bottom'],[57,25,87,99]):p.locator('#crop'+key).fill(str(val))
        p.locator('#applyCropBounds').click()
        p.locator('#rangeStart').fill('3.7');p.locator('#rangeEnd').fill('6.4');p.locator('#applyRange').click()
        p.locator('#shotType').select_option('jump')
        p.locator('#analyze').click()
        expect(p.locator('#analyze')).to_be_enabled(timeout=180000)
        result=report(p)
        assert result['source']=='local-video' and result['analysisRange']=={'start':3.7,'end':6.4}
        print('Native H.264 stock scan:',actual['w'],actual['h'],'source duration',actual['duration'],'coverage',result['coverage'],'candidates',len(result['shots']),'score',result['score'],flush=True)
    print('PASS valid replacement resets prior scope/marks and retires old media URL; corrupt and unavailable named samples retained previous source',flush=True)
    p.locator('#tryDemo').click()
    expect(p.locator('#badge')).to_have_text('SYNTHETIC DEMO')
    assert actual['src'] in p.evaluate('window.revoked')
    assert p.locator('#video').evaluate("v=>!v.getAttribute('src')")
    expect(p.locator('#releaseToggle')).to_be_hidden()
    assert not errors,errors
    assert all(u.startswith(base) or u.startswith('blob:') or u.startswith('data:') for u in requests),requests
    b.close()
