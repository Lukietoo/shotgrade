"""Mobile Chromium emulation; real browser local inference, not physical iOS/Android testing."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
out=Path('test-results');out.mkdir(exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('SHOTGRADE_CHROME') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,accept_downloads=True)
    requests=[];page.on('request',lambda r:requests.append(r.url))
    base=os.getenv('SHOTGRADE_URL','http://127.0.0.1:5178');page.goto(base);page.locator('#settings').evaluate('(e)=>e.open=true');page.locator('#reportDetails').evaluate('(e)=>e.open=true')
    page.locator('#tryDribble').tap()
    expect(page.locator('#ballReport')).to_contain_text('Partial ball track',timeout=180000)
    expect(page.locator('#ballScan')).to_be_enabled(timeout=180000)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    expect(page.locator('#handWarning')).to_be_visible()
    page.screenshot(path=str(out/'mobile-s9-ball.png'),full_page=True)
    # User confirmation reanalyzes existing pose data; it discards stale per-candidate ball annotations.
    page.locator('#side').select_option('right');expect(page.locator('#handWarning')).to_be_hidden()
    expect(page.locator('#ballReport')).to_be_hidden()
    expect(page.locator('#score')).not_to_have_text('—')
    with page.expect_download() as d:page.locator('#exportReport').tap()
    d.value.save_as(str(out/'mobile-confirmed-report.html'))
    content=(out/'mobile-confirmed-report.html').read_text()
    assert 'user-selected' in content and 'Dribble to shot (S9)' in content
    report=b.new_page();report.goto((out/'mobile-confirmed-report.html').resolve().as_uri())
    report.pdf(path=str(out/'mobile-report-print-test.pdf'),format='A4',prefer_css_page_size=True,print_background=True)
    assert all(u.startswith(base) or u.startswith('blob:') or u.startswith('data:') for u in requests),requests
    print('PASS mobile-emulated real S9, no horizontal overflow, hand confirmation and offline printable report')
    b.close()
