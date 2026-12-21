"""Removed slide, upload, legacy navigation and missing cutting source remain safe."""
import json,shutil
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)));Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=shutil.which('chromium')or shutil.which('google-chrome'),args=['--no-sandbox']);page=b.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  def route(r):
   if '/api/' in r.request.url:r.fulfill(json={'data':{'session':None,'user':None,'csrf':'fixture'},'error':None})
   elif r.request.url.startswith('http://127.0.0.1:'):r.continue_()
   else:r.fulfill(body='')
  page.route('**/*',route);page.goto(f'http://127.0.0.1:{server.server_port}/#s22',wait_until='networkidle')
  assert page.locator('#s22,#upload-panel-completedfabric,option[value=completedfabric]').count()==0
  assert page.evaluate('!SLIDES.some(s=>s.number===22)&&resolveSlideNumber(22)===0&&requestedSlideFromHash("#s22")===0')
  page.evaluate("SITE_AUTH_USER={id:'fixture',role:'admin',status:'active',permissions:{}};SITE_SESSION_GENERATION++;goSlide(22)")
  assert page.locator('.slide.active').get_attribute('id')=='s0'
  assert page.evaluate("async()=>{const kinds=[];SB.reportSnapshot=async kind=>{kinds.push(kind);return {data:{model:'fabric-readiness-stock-v1',report:null,rows:[],unkeyed_source_rows:[],integrity:{complete:true,row_count:0,source_row_count:0,batch_id:null}},error:null}};const r=await loadSharedReport('gantt-cutting');return r.model==='fabric-readiness-stock-v1'&&r.rows.length===0&&kinds.join(',')==='readiness-stock'}")
  assert not errors,errors;b.close()
finally:server.shutdown()
print('PASS Slide 22/upload absent, old links resolve Home, retired routes stay removed; operational reads use only the new Readiness source, no JavaScript errors')
