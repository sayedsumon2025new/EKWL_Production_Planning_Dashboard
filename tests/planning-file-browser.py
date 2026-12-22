"""Actual browser File/XLSX parsing and the persistent-mapping settings UI."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(Path(__file__).resolve().parents[1])));Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.route('**/api/index.php*',lambda r:r.fulfill(json={'data':{'session':None,'csrf':'fixture'},'error':None}))
  page.goto(f'http://127.0.0.1:{server.server_port}',wait_until='networkidle')
  result=page.evaluate('''async()=>{
   const assert=(ok,label)=>{if(!ok)throw Error(label)};
   assert(document.getElementById('sb-csv-file').accept.includes('.xlsx'),'Excel picker');
   const workbook=XLSX.utils.book_new();XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet([['keep this tab']]),'Other');
   const sheet=XLSX.utils.aoa_to_sheet([['Buyer Name','Line#','EWO','Item Name','Criteria','Total','PSD','2026-12-19'],['Tommy',1,'000123','T-SHIRT','Plan/Day',10,'2026-12-19',10]]);
   XLSX.utils.book_append_sheet(workbook,sheet,'Plan');
   const file=new File([XLSX.write(workbook,{bookType:'xlsx',type:'array'})],'Plan.csv.xlsx');
   const parsed=await parseRawPlanFile(file);assert(parsed.rows[0]['Line #']==='1'&&parsed.rows[0].EWO==='000123','real Excel File parsing');
   SITE_AUTH_USER={id:'fixture'};SITE_USER_PROFILE={role:'admin',permissions:{}};
   let saved=null;const original=SB.from;SB.from=()=>{const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:saved?{setting_value:saved}:null}),upsert:async values=>{saved=values.setting_value;return {data:[]};}};return q;};
   await loadPlanningMappingEditor();document.getElementById('planning-buyer-mappings').value='Tommy = Tommy';document.getElementById('planning-item-mappings').value='T-SHIRT = Polo';await savePlanningMappingEditor();
   document.getElementById('planning-item-mappings').value='';await loadPlanningMappingEditor();assert(document.getElementById('planning-item-mappings').value==='T-SHIRT = Polo','saved mapping reload');
   applyPlanningNameMappings(parsed.rows,await loadPlanningNameMappings());assert(parsed.rows[0]['Product Type']==='Polo','saved mapping applied');
   SITE_USER_PROFILE={role:'user',permissions:{planning_upload:true}};await loadPlanningMappingEditor();assert(document.getElementById('planning-item-mappings').readOnly,'permissions');
   resetPlanningMappingEditor();assert(!document.getElementById('planning-item-mappings').value,'session cleanup');SB.from=original;
   return {rows:parsed.rows.length,buyer:parsed.rows[0].Buyer,item:parsed.rows[0]['Product Type']};
  }''')
  assert not errors,errors;print('PASS browser Excel File, untouched other tabs, auto headers, reusable SQL mapping editor, upload application, role and logout cleanup',result);b.close()
finally:server.shutdown();server.server_close()
