"""Isolated SQL lossless 27-column readiness uploads; no business formula rewrites."""
from client import *
import hashlib,subprocess
assert BASE.startswith('http://127.0.0.1:18080/')
prefix="require '/app/backend/src/bootstrap.php';require '/app/backend/src/retire-slide22.php';if(Ekwl\\config()['environment']!=='staging'||!str_contains(Ekwl\\config()['dsn'],'dbname=ekwl_test_'))exit(9);"
subprocess.check_call(['docker','exec','ekwl-migration-api','php','-r',prefix+"Ekwl\\db()->exec('DROP TABLE IF EXISTS ekwl_fabric_cutting_readiness_rows');Ekwl\\db()->exec('DROP TABLE IF EXISTS ekwl_fabric_cutting_readiness_uploads');"])
auth=json.loads(Path(sys.argv[1]).read_text());c=Client();c.login(auth['email'],auth['password']);route='fabric-cutting-readiness'
def read(client=c):return client.call(route,{'action':'read'})['data']
initial=read();h=initial['headers'];assert len(h)==27 and initial['rows']==[] and initial['setup_required']
base=['001234',' Buyer ','Style','Black','00012.00','9.0','0','0.7500','0','','','2026-12-20','0','Review\n<original>','','','','','Black','12','0','2026-12-20','','Missing','Exact','2026-12-20','']
assert len(base)==27
rows=[base.copy() for _ in range(205)]
rows[-1][0]='270911';rows[-1][4]='10887.0';rows[-1][9]='11044'
def begin(client=c,count=len(rows)):
 return client.call(route,{'action':'begin','file_name':'Readiness.csv','expected_rows':count,'headers':h,'file_sha256':hashlib.sha256(json.dumps(rows).encode()).hexdigest()})['data']['id']
id=begin();c.call(route,{'action':'finalize','id':id},expected=409)
c.call(route,{'action':'chunk','id':id,'start_row':3,'rows':[rows[0]]},expected=409)
bad=rows[0].copy();bad[4]=12;c.call(route,{'action':'chunk','id':id,'start_row':2,'rows':[bad]},expected=400)
assert read()['rows']==[]
for i in range(0,len(rows),100):
 payload={'action':'chunk','id':id,'start_row':i+2,'rows':rows[i:i+100]};r=c.call(route,payload)['data'];assert r['received_rows']==min(i+100,len(rows));assert c.call(route,payload)['data']['retry']
bad=rows[0].copy();bad[4]='other';c.call(route,{'action':'chunk','id':id,'start_row':2,'rows':[bad]},expected=409)
c.call(route,{'action':'finalize','id':id});assert c.call(route,{'action':'finalize','id':id})['data']['status']=='SUCCESS'
out=read();assert out['rows']==rows and out['integrity']['batch_id']==id and out['integrity']['row_count']==205
# A replacement remains invisible while staged; an owned abort removes only staging.
other=begin(count=1);c.call(route,{'action':'chunk','id':other,'start_row':2,'rows':[base]});assert read()==out
c.call(route,{'action':'abort','id':other});assert read()==out
c.call(route,{'action':'abort','id':id},expected=409)
email='readiness-'+secrets.token_hex(4)+'@fixture.invalid';password='Fixture-'+secrets.token_hex(12)
c.call('users',{'action':'create','email':email,'password':password,'role':'user','status':'active','permissions':{'slide_11':True}})
viewer=Client();viewer.login(email,password);assert read(viewer)['rows']==rows
viewer.call(route,{'action':'begin'},expected=403);viewer.call(route,{'action':'abort','id':id},expected=403)
Client().call(route,{'action':'read'},expected=401)
# SQL evidence: source headings are actual TEXT columns, not converted measures.
prefix="require '/app/backend/src/bootstrap.php';require '/app/backend/src/retire-slide22.php';if(Ekwl\\config()['environment']!=='staging'||!str_contains(Ekwl\\config()['dsn'],'dbname=ekwl_test_'))exit(9);"
code="echo json_encode(['columns'=>Ekwl\\run(\"SELECT column_name,data_type FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='ekwl_fabric_cutting_readiness_rows' ORDER BY ordinal_position\")->fetchAll(),'retired'=>Ekwl\\slide22Existing()]);"
sql=json.loads(subprocess.check_output(['docker','exec','ekwl-migration-api','php','-r',prefix+code],text=True));assert [x['column_name'] for x in sql['columns'][2:]]==h and all(x['data_type']=='text' for x in sql['columns'][2:]) and not sql['retired']
print('PASS exact 27 SQL TEXT columns, original 205 rows and duplicate/blank/zero/text precision, chunk retries, atomic activation, staging abort, permissions and Slide 22 remains absent')
