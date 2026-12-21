"""Isolated SQL and browser: Readiness drives both forecasts; raw source is unchanged."""
from client import *
import hashlib,subprocess,shutil
from playwright.sync_api import sync_playwright
assert BASE.startswith('http://127.0.0.1:18080/')
auth=json.loads(Path(sys.argv[1]).read_text());c=Client();c.login(auth['email'],auth['password']);route='fabric-cutting-readiness';h=c.call(route,{'action':'read'})['data']['headers']
def raw(ewo='270911',color='Black'):
 v=['']*27
 for i,s in {0:ewo,3:color,4:'1000.0',8:'1500',9:'600',10:'900',13:'Ready to Cut',16:'400.0',18:color,19:'1000',21:'2026-12-20',23:'Valid',24:'Exact',25:'2026-12-20'}.items():v[i]=s
 return v
def upload(rows,activate=True):
 id=c.call(route,{'action':'begin','file_name':'Readiness stock.csv','headers':h,'expected_rows':len(rows),'file_sha256':hashlib.sha256(json.dumps(rows).encode()).hexdigest()})['data']['id']
 c.call(route,{'action':'chunk','id':id,'start_row':2,'rows':rows})
 if activate:c.call(route,{'action':'finalize','id':id})
 return id
def stock(client=c,expected=200):return client.call('reports/snapshot',{'kind':'readiness-stock'},expected=expected).get('data')
rows=[raw(),raw('270911','Blue'),raw('270912','Black'),raw('270913'),raw('270913'),raw('270914'),raw('270915'),raw('270916'),raw('270917'),raw('270918 / 270919')]
rows[5][13]='RFD mapping review';rows[6][23]='Cumulative decrease — verify adjustment';rows[7][18]='Navy';rows[8][19]='1200'
id=upload(rows);out=stock();by={(r['ewo'],r['color']):r for r in out['rows']}
assert out['integrity']['source_row_count']==10 and out['unkeyed_source_rows']==[11]
assert by['270911','Black']['total_cut']==600 and by['270911','Black']['cuttable']==400
assert by['270913','Black']['total_cut']is None and by['270913','Black']['source_rows']==[5,6]
assert by['270914','Black']['total_cut']==600 and by['270914','Black']['cuttable']is None
assert by['270915','Black']['total_cut']is None and by['270916','Black']['total_cut']is None
assert by['270917','Black']['total_cut']==600 and by['270917','Black']['cuttable']is None
assert c.call(route,{'action':'read'})['data']['rows']==rows
staged=upload([raw()],False);assert stock()==out;c.call(route,{'action':'abort','id':staged})
for permission in ['slide_7','slide_20',None]:
 email='stock-'+secrets.token_hex(4)+'@fixture.invalid';password='Fixture-'+secrets.token_hex(12)
 c.call('users',{'action':'create','email':email,'password':password,'role':'user','status':'active','permissions':{permission:True}if permission else {}})
 viewer=Client();viewer.login(email,password);result=stock(viewer,200 if permission else 403)
 if permission:assert result==out
 viewer.call(route,{'action':'read'},expected=403);viewer.call(route,{'action':'begin'},expected=403)
Client().call('reports/snapshot',{'kind':'readiness-stock'},expected=401)
c.call('reports/snapshot',{'kind':'readiness-stock'},csrf=False,expected=403)
with sync_playwright()as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium')or shutil.which('google-chrome'),args=['--no-sandbox']);ctx=b.new_context();url=BASE.split('api/')[0];ctx.add_cookies([{'name':x.name,'value':x.value,'url':url,'httpOnly':True,'sameSite':'Strict'}for x in c.jar]);page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.fulfill(body=''));page.goto(url,wait_until='networkidle');page.wait_for_function('SITE_AUTH_USER!==null')
 page.evaluate('''()=>{ACTIVE_PLAN_UPLOAD={id:'fixture-plan'};getChassisMasterLines=()=>new Set([1,2]);DATA=[{record_id:1,line:1,ewo:'270911',color:'Black',deliverydate:'2026-12-25',print:'No',emb:'No',smv:6},{record_id:2,line:2,ewo:'270911',color:'Black',deliverydate:'2026-12-24',print:'No',emb:'No',smv:6}];DAILY_PLAN=DATA.map((r,i)=>({...r,date:'2026-12-21',value:i?600:500}));SEWING_IO_DATA=[{ewo:'270911',color:'Black',line_no:1,input:100,output:100,wip:0,reject:0},{ewo:'270911',color:'Black',line_no:2,input:0,output:0,wip:0,reject:0}];DATE_WISE_PRODUCTION_DATA=[{output_date:'2026-12-20'}];invalidateSharedReports(['gantt-cutting']);}''')
 page.evaluate("async()=>{await loadSharedReport('gantt-cutting');const m=getGanttStock();window.integrationPair=m.pairs.get(gsPair('270911','Black'));window.integrationInput={...ganttStockInput(),dates:['2026-12-21'],lines:[1,2],selected:[0,1,2,3,4],sah:[],clock:[],dailyCapacity:110,planTotals:{'2026-12-21':110},sources:{fabric:[],size:[],accessories:[],embellishment:[]},overrides:{}};window.integrationSummary=buildGanttDailySummary(integrationInput);window.integrationLoss=buildLoadAnalysisLoss(integrationInput);}")
 assert page.evaluate('integrationPair.cut===600&&integrationPair.cutting===500&&integrationPair.cuttable===400')
 assert page.evaluate('integrationSummary.days[0].values[3]===900&&integrationSummary.days[0].values[4]===90&&integrationLoss.days[0].forecast===90')
 popup=page.evaluate("ganttHoverHtml({ewo:'270911',line:1,date:'2026-12-21',qty:500,selectedColors:['Black'],planColors:[{color:'Black',qty:500}],cellEwos:[]},null)")
 assert 'Total Cutting · cumulative PCS'in popup and 'Readiness stock.csv'in popup and '2026-12-20'in popup and 'Ready to Cut WIP · order capped'in popup
 updated=[r.copy() for r in rows];updated[0][9]='650';updated[0][10]='850';updated[0][16]='350';newid=upload(updated)
 page.evaluate("async()=>{invalidateUploadDependencies('fabricreadiness');await loadSharedReport('gantt-cutting');}")
 assert page.evaluate('GANTT_RFD_CUTTING.report.id')==newid
 assert page.evaluate("getGanttStock().pairs.get(gsPair('270911','Black')).cut===650&&getGanttStock().pairs.get(gsPair('270911','Black')).cuttable===350")
 assert not errors,errors;b.close()
assert c.call(route,{'action':'read'})['data']['rows']==updated
prefix="require '/app/backend/src/bootstrap.php';require '/app/backend/src/retire-slide22.php';if(Ekwl\\config()['environment']!=='staging'||!str_contains(Ekwl\\config()['dsn'],'dbname=ekwl_test_'))exit(9);"
assert json.loads(subprocess.check_output(['docker','exec','ekwl-migration-api','php','-r',prefix+'echo json_encode(Ekwl\\slide22Existing());'],text=True))==[]
print('PASS real SQL Readiness projection, strict pairs, duplicate/review gates, staging, separate Slide 7/20 permissions, real browser Gantt/Load Analysis forecast parity, popup provenance, upload invalidation and immutable raw source')
