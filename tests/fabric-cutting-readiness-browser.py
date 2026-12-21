"""Real Slide 11 tab, raw export, upload read-back, mobile and stale/logout guards."""
import csv,io,json,shutil,sys
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
# Read the shared header contract without copying source report data.
headers=json.loads((root/'fabric-cutting-readiness.js').read_text().split('const FCR_HEADERS=',1)[1].split(';',1)[0])
rows=[]
for i in range(205):
 r=['']*27;r[0]=str(270000+i);r[1]='Buyer A' if i%2==0 else 'Buyer B';r[2]='<source style>';r[3]='Black' if i%2==0 else 'Blue';r[4]='00012.00';r[5]='9.0';r[6]='0';r[7]='0.7500';r[13]='Ready to Cut' if i%2==0 else 'Review';r[23]='Missing';r[24]='Exact';r[25]='2026-12-20';rows.append(r)
report={'id':'11111111-1111-4111-8111-111111111111','file_name':'Readiness.csv','expected_rows':205,'received_rows':205,'completed_at':'2026-12-20 10:00:00'}
def data():return {'headers':headers,'report':report.copy(),'rows':[r.copy() for r in rows],'integrity':{'complete':True,'row_count':len(rows),'batch_id':report['id']}}
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)));Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=shutil.which('chromium')or shutil.which('google-chrome'),args=['--no-sandbox']);page=b.new_page(viewport={'width':1800,'height':1000});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));calls=[];staged=[]
  def route(r):
   if '/api/' in r.request.url:
    payload=r.request.post_data_json if r.request.method=='POST' else {};result={'session':None,'user':None,'csrf':'fixture'}
    if 'route=fabric-cutting-readiness' in r.request.url:
     calls.append(payload['action']);action=payload['action']
     if action=='read':result=data()
     elif action=='begin':staged.clear();result={'id':'22222222-2222-4222-8222-222222222222'}
     elif action=='chunk':staged.extend(payload['rows']);result={'received_rows':len(staged)}
     elif action=='finalize':rows[:]=staged;report.update(id='22222222-2222-4222-8222-222222222222',expected_rows=len(rows),received_rows=len(rows));result={'status':'SUCCESS'}
     else:result={}
    r.fulfill(json={'data':result,'error':None})
   elif r.request.url.startswith('http://127.0.0.1:'):r.continue_()
   else:r.fulfill(body='')
  page.route('**/*',route);page.goto(f'http://127.0.0.1:{server.server_port}',wait_until='networkidle')
  page.evaluate("SITE_AUTH_USER={id:'fixture',role:'admin'};SITE_USER_PROFILE={role:'admin',status:'active',permissions:{}};SITE_SESSION_GENERATION++;unlockSite(SITE_AUTH_USER,SITE_USER_PROFILE);ensureSharedReports=async()=>{};refreshDashboardAfterSuccessfulUpload=async source=>{window.lastReadinessRefresh=source};renderS12=()=>{};goSlide(11)")
  assert page.locator('#fcr-panel-analysis').is_visible() and not calls
  page.locator('#fcr-tab-readiness').click();page.wait_for_function('FCR_DATA!==null&&FCR_LOADING===null');assert calls==['read']
  assert page.locator('#fcr-table th').count()==27 and page.locator('#fcr-table tbody tr').count()==50
  assert page.locator('#fcr-table tbody tr').first.locator('td').nth(4).text_content()=='00012.00'
  assert page.locator('#fcr-table tbody tr').first.locator('td').nth(2).text_content()=='<source style>'
  page.locator('#fcr-last').click();assert page.locator('#fcr-table tbody tr').count()==5
  with page.expect_download() as d:page.locator('#fcr-export').click()
  exported=list(csv.reader(Path(d.value.path()).open(encoding='utf-8-sig',newline='')));assert exported==[headers]+rows
  page.locator('#fcr-search').fill('270204');assert page.locator('#fcr-table tbody tr').count()==1
  page.evaluate('clearFabricReadinessFilters()');page.locator('#fcr-buyer').select_option('Buyer B');assert page.evaluate('FCR_FILTERED.length')==102
  page.locator('#fcr-status').select_option('Ready to Cut');assert page.evaluate('FCR_FILTERED.length')==0
  page.evaluate('clearFabricReadinessFilters()');page.locator('#fcr-tab-analysis').click();page.locator('#fcr-tab-readiness').click();assert calls==['read']
  for width in [1800,721,390]:
   page.set_viewport_size({'width':width,'height':1000});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  page.set_viewport_size({'width':1800,'height':1000})
  # Exercise the actual upload controls and post-finalize source read-back.
  upload=[r.copy() for r in rows[:3]];upload[0][0]='001234';upload[0][13]='Review\noriginal';buf=io.StringIO(newline='');writer=csv.writer(buf);writer.writerow(headers);writer.writerows(upload)
  page.evaluate("document.getElementById('upload-modal').style.display='flex';selectUploadReport('fabricreadiness')")
  page.locator('#fcr-file').set_input_files({'name':'Fabric & Cutting Readiness.csv','mimeType':'text/csv','buffer':buf.getvalue().encode()});page.wait_for_function('FCR_PREVIEW!==null');page.locator('#fcr-upload-button').click();page.wait_for_function("document.getElementById('fcr-upload-message').textContent.includes('Saved and verified')")
  assert page.evaluate('lastReadinessRefresh')=='fabricreadiness';assert page.evaluate('FCR_ROWS')==upload and calls[-4:]==['begin','chunk','finalize','read']
  page.evaluate("document.getElementById('upload-modal').style.display='none'")
  # A forced refresh fences exports and cannot republish a signed-out response.
  page.evaluate("()=>{window.previousRequest=SB.request;SB.request=()=>new Promise(resolve=>window.resolveReadiness=resolve);window.delayedTask=loadFabricReadiness(true);}");assert page.locator('#fcr-export').is_disabled()
  page.evaluate("resetFabricReadiness();SITE_AUTH_USER=null;resolveReadiness({data:"+json.dumps(data())+",error:null})")
  page.wait_for_timeout(50);assert page.evaluate('FCR_DATA===null&&FCR_ROWS.length===0');assert page.locator('#fcr-table tbody tr').count()==0
  assert not errors,errors;b.close()
 print('PASS actual Slide 11 tabs, 27 raw columns, all-page CSV export, combined filters, pagination, mobile, upload controls/read-back and stale/logout fencing')
finally:server.shutdown()
if len(sys.argv)>1:
 sys.path.insert(0,str(root/'tests/mysql'));from client import Client,BASE
 auth=json.loads(Path(sys.argv[1]).read_text());c=Client();c.login(auth['email'],auth['password']);expected=c.call('fabric-cutting-readiness',{'action':'read'})['data']
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=shutil.which('chromium')or shutil.which('google-chrome'),args=['--no-sandbox']);ctx=b.new_context();ctx.add_cookies([{'name':x.name,'value':x.value,'url':BASE.split('api/')[0],'httpOnly':True,'sameSite':'Strict'} for x in c.jar]);page=ctx.new_page();page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(BASE.split('api/')[0]) else r.fulfill(body=''));page.goto(BASE.split('api/')[0],wait_until='networkidle');page.wait_for_function('SITE_AUTH_USER!==null');page.evaluate("goSlide(11);selectFabricReadinessTab('readiness')");page.wait_for_function('FCR_DATA!==null&&FCR_LOADING===null');assert page.evaluate('FCR_ROWS')==expected['rows'];page.locator('#fcr-search').fill('270911');assert page.locator('#fcr-table tbody tr').count()==1;assert page.locator('#fcr-table tbody tr td').nth(4).text_content()=='10887.0';assert page.locator('#fcr-table tbody tr td').nth(9).text_content()=='11044';b.close()
 print('PASS authenticated browser parity with actual PHP/MySQL source rows and original 270911 Black values')
