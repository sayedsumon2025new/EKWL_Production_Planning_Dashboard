"""Offline Slide 22 flow; optional supplied CSV is never copied into the repo."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import sys
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':1440,'height':1000});errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda route:route.continue_() if route.request.url.startswith(f'http://127.0.0.1:{server.server_port}/') else route.fulfill(body=''))
        page.goto(f'http://127.0.0.1:{server.server_port}/',wait_until='networkidle')
        page.evaluate('''() => {
          SITE_USER_PROFILE={role:'admin',status:'active',permissions:{}};SITE_AUTH_USER={id:'fixture'};
          document.body.classList.remove('site-locked');document.getElementById('site-login-gate').style.display='none';refreshSbAuth=()=>{};applySitePermissions();
          loadActiveModuleRows=async()=>[];
          goSlide(22);selectRfdTab('completedfabric');openUploadModal();selectUploadReport('completedfabric');
        }''')
        assert page.locator('.stab[data-s="22"]').inner_text().strip()=='22 RFD'
        assert page.locator('#upload-panel-completedfabric').is_visible()
        if len(sys.argv)>1:
            page.locator('#cf-file').set_input_files(sys.argv[1]);expected=660
        else:
            csv='EWO,Color,Order Qty (PCS),Body Booking KG,Body Receive KG,Balance KG,Receive %,Status,Matching Type,EWO Status\n'+ '\n'.join(f'00{i},Blue,100,12.50,1.20,,9.600000000000001,Short,Exact Match,Open' for i in range(61))
            page.locator('#cf-file').set_input_files({'name':'synthetic.csv','mimeType':'text/csv','buffer':csv.encode()});expected=61
        page.wait_for_function("document.getElementById('cf-upload-msg').textContent.includes('Local preview')")
        page.evaluate('closeUploadModal()')
        assert page.locator('#s22').count()==1
        assert page.locator('#completedfabric-panel').is_visible()
        assert page.locator('#rfd-tab').count()==1
        assert page.locator('#booking-tab').count()==1
        assert page.locator('#cf-table thead th').count()==11
        assert page.locator('#cf-table tbody tr').count()==50
        assert f'/ {expected} rows' in page.locator('#cf-msg').inner_text()
        source=page.evaluate('CF_ROWS[0]')
        for column,key in [(3,'Order Qty (PCS)'),(4,'Body Booking KG'),(5,'Body Receive KG'),(6,'Balance KG'),(7,'Receive %')]:
            cell=page.locator('#cf-table tbody tr').first.locator('td').nth(column).inner_text()
            assert '.' not in cell,(key,cell)
            if key=='Receive %' and source[key].strip():assert cell.endswith('%'),cell
        assert page.evaluate('CF_ROWS[0]')==source

        page.locator('#cf-pagination button').last.click()
        assert 'Page 2 /' in page.locator('#cf-pagination').inner_text()
        page.locator('#cf-search').fill('does-not-exist')
        assert page.locator('#cf-table tbody').inner_text()=='No matching rows.'
        page.locator('#s22 button',has_text='Clear filters').click()
        assert page.locator('#cf-table tbody tr').count()==50
        page.locator('#cf-status').select_option('Short')
        assert all(v=='Short' for v in page.locator('#cf-table tbody tr td:nth-child(9)').all_text_contents())
        page.evaluate('''() => {SITE_USER_PROFILE={role:'user',status:'active',permissions:{slide_22:true}};applySitePermissions();goSlide(22);refreshUploadReportOptions();}''')
        assert page.locator('#s22').is_visible()
        assert page.locator('option[value="completedfabric"]').evaluate('(el)=>el.hidden')
        page.evaluate('''() => {SITE_USER_PROFILE.permissions={};applySitePermissions();goSlide(22);}''')
        assert page.evaluate('CURRENT_SLIDE')==0
        assert not errors,errors
        browser.close()
        print('PASS Slide 22 navigation, 10 source columns, supplied CSV preview, pagination, filters and permissions')
finally:server.shutdown()
