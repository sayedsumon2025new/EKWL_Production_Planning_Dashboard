"""Deterministic slow-source popup regression; no production API calls."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)));Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page(viewport={'width':1280,'height':1000});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(f'http://127.0.0.1:{server.server_port}/') else r.fulfill(body=''))
  page.goto(f'http://127.0.0.1:{server.server_port}/',wait_until='networkidle')
  page.evaluate('''() => {
   SITE_AUTH_USER={id:'fixture'};SITE_USER_PROFILE={role:'admin',permissions:{}};document.body.classList.remove('site-locked');document.getElementById('site-login-gate').remove();
   getGanttStock=()=>({pairs:new Map(),details:new Map(),source:null});
   window.popupCalls=[];window.popupPending=[];
   SB.reportSnapshot=(kind,{ewo})=>{popupCalls.push({kind,ewo});return new Promise(resolve=>popupPending.push({kind,ewo,resolve}));};
   window.popupResolve=ewo=>{for(const item of popupPending.filter(x=>x.ewo===ewo)){const rows=item.kind==='gantt-orderbank'?[{EWO:ewo,GmtColor:'Blue',OrderQty:'777'}]:[{row_data:{EWO:ewo,Color:'Blue','Next Action to Do\\n(What)':'Approved','Sewing Trims Pending Stts':'Ready'}}];item.resolve({data:{format:'report-rows-v1',kind:item.kind,rows,integrity:{complete:true,row_count:rows.length}}});}popupPending=popupPending.filter(x=>x.ewo!==ewo);};
   window.popupCell=document.createElement('button');document.body.append(popupCell);
   const a={ewo:'272657',line:44,date:'2026-11-30',qty:351,color:'Blue',planColors:[{color:'Blue',qty:351},{color:'White',qty:10}]};
   popupCell.dataset.gantt=encodeURIComponent(JSON.stringify({...a,cellEwos:[a,{...a,ewo:'271995',qty:53,planColors:[{color:'Blue',qty:53}]}]}));
   window.popupTask=showGanttPopup(popupCell);
  }''')
  assert page.locator('#ewo-gantt-dialog').is_visible()
  assert page.locator('.gt-card.gt-planning').is_visible()
  assert '351' in page.locator('.gt-planning').inner_text()
  assert 'Loading' in page.locator('.gt-size').inner_text()
  assert page.evaluate('popupCalls.length')==3
  page.locator('[data-popup-ewo="271995"]').click();assert page.evaluate('popupCalls.length')==6
  page.evaluate("popupResolve('272657')");assert '271995' in page.locator('.gt-title').inner_text();assert 'Loading' in page.locator('.gt-size').inner_text()
  page.evaluate("popupResolve('271995')");page.wait_for_function("document.querySelector('.gt-size').textContent.includes('Approved')")
  assert '777' in page.locator('.gt-planning').inner_text()
  page.locator('[data-popup-ewo="272657"]').click();page.wait_for_function("document.querySelector('.gt-title').textContent.includes('272657') && document.querySelector('.gt-size').textContent.includes('Approved')")
  count=page.evaluate('popupCalls.length');page.locator('.gt-color-select').select_option('White');assert page.evaluate('popupCalls.length')==count
  page.locator('.gt-modal-close').click();page.evaluate("showGanttPopup(popupCell,'Blue','272657')");page.wait_for_function("document.querySelector('.gt-size').textContent.includes('Approved')");assert page.evaluate('popupCalls.length')==count
  assert not errors,errors;browser.close();print('PASS immediate known cards with unresolved SQL, three narrow cold reads, stale-EWO isolation, color-switch/reopen without new requests')
finally:server.shutdown()
