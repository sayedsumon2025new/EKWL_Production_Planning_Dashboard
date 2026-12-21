"""Owned staging bulk writes/recovery against a NEW isolated localhost fixture only."""
from client import *
from datetime import date,timedelta
import subprocess
assert BASE.startswith('http://127.0.0.1:18080/')
auth=json.loads(Path(sys.argv[1]).read_text());c=Client();c.login(auth['email'],auth['password'])
def begin(n,days=90):
 return c.query('plan_uploads',op='insert',rows=[dict(file_name='wide-plan.csv',row_count=n,expected_daily_rows=n*days,planning_month='2026-12-01',sequence_no=1,planning_id='P01')],fields='id',single='required')['data']['id']
def insert(table,rows,expected=200):return c.query(table,op='insert',rows=rows,expected=expected)['data']
def finish(id,expected=200):return c.query('plan_uploads',op='update',filters=[['eq','id',id]],values={'status':'complete'},expected=expected)
def record(id,i,total='90.00000090'):return dict(upload_id=id,source_row=i+2,is_summary_row=False,line_no='Line 1',buyer='Buyer',ewo='00123',col='Black',criteria='Plan/Day',total=total)
id=begin(1000);records=[]
insert('plan_records',['invalid-row'],400)
for offset in range(0,1000,100):
 rows=[record(id,i) for i in range(offset,offset+100)];out=insert('plan_records',rows);assert insert('plan_records',rows)==out;records+=out
assert len({r['id'] for r in records})==1000
insert('plan_records',[{**record(id,0),'buyer':'changed'}],409)
insert('plan_records',[record(id,0),{**record(id,0),'total':1}],409)
insert('plan_records',[{**record(id,0),'source_row':1002}],400)
insert('plan_records',[{**record(id,0),'buyer':'x'*256}],400)
insert('plan_records',[{**record(id,0),'total':'10000000000000000'}],400)
finish(id,409)
# Daily chunks include a replay after an unknown committed response; no duplicate cells.
cells=[dict(upload_id=id,record_id=r['id'],plan_date=str(date(2026,12,1)+timedelta(days=d)),value='1.00000001') for r in records for d in range(90)]
started=time.monotonic()
for offset in range(0,len(cells),400):
 out=insert('plan_daily',cells[offset:offset+400]);assert len(out)==400
 if offset==0:assert insert('plan_daily',cells[:400])==out
insert('plan_daily',[{**cells[0],'value':2}],409)
other=begin(1,1);foreign=insert('plan_records',[record(other,0,'1')])[0]
insert('plan_daily',[{**cells[0],'record_id':foreign['id']}],403)
insert('plan_daily',[cells[0],{**cells[1],'upload_id':other}],400)
finish(id);finish(id) # Completion retry is idempotent.
insert('plan_daily',[cells[0]],403)
proof=c.call('planning/snapshot',{'upload_id':id})['data'];assert proof
# Count bulk SQL directly on the same isolated connection, independent of timing.
prefix="require '/app/backend/src/bootstrap.php';require '/app/backend/src/auth.php';require '/app/backend/src/query.php';if(Ekwl\\config()['environment']!=='staging'||!str_contains(Ekwl\\config()['dsn'],'dbname=ekwl_test_'))exit(9);"
code="$u=Ekwl\\run('SELECT * FROM ekwl_site_users LIMIT 1')->fetch();$rows=Ekwl\\run('SELECT upload_id,record_id,plan_date,value FROM ekwl_plan_daily WHERE upload_id=? LIMIT 800',['"+id+"'])->fetchAll();Ekwl\\run(\"UPDATE ekwl_plan_uploads SET status='processing' WHERE id=?\",['"+id+"']);$before=Ekwl\\run(\"SHOW SESSION STATUS LIKE 'Com_stmt_execute'\")->fetch()['Value'];Ekwl\\insertPlanningRows('plan_daily',$rows,$u);$after=Ekwl\\run(\"SHOW SESSION STATUS LIKE 'Com_stmt_execute'\")->fetch()['Value'];echo $after-$before;"
count=int(subprocess.check_output(['docker','exec','ekwl-migration-api','php','-r',prefix+code],text=True));assert count<20,count
finish(id)
# Existing complete snapshot survives malformed replacements.
for criteria,total,dates in [('Plan/Day','3',['2026-12-01','2026-12-02']),('Total','2',['2026-12-01','2026-12-02']),('Plan/Day','2',['2026-12-01',None])]:
 bad=begin(1,2);r=insert('plan_records',[{**record(bad,0,total),'criteria':criteria}])[0]
 valid=[dict(upload_id=bad,record_id=r['id'],plan_date=d,value='1') for d in dates if d]
 insert('plan_daily',valid);finish(bad,409)
assert c.query('plan_uploads',filters=[['eq','id',id]])['data'][0]['status']=='complete'
print(f'PASS 90,000 daily cells, exact source-key retries and activation; 800-cell replay {count} SQL executions; ownership/conflicts/limits, bad totals/empty plans/incomplete grids blocked ({time.monotonic()-started:.1f}s)')
