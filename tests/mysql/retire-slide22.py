"""Real MySQL retirement: child/parent drops, idempotence, unrelated data, API fences."""
from client import *
import subprocess
assert BASE.startswith('http://127.0.0.1:18080/')
auth=json.loads(Path(sys.argv[1]).read_text());c=Client();c.login(auth['email'],auth['password'])
prefix="require '/app/backend/src/bootstrap.php';require '/app/backend/src/retire-slide22.php';if(Ekwl\\config()['environment']!=='staging'||!str_contains(Ekwl\\config()['dsn'],'dbname=ekwl_test_'))exit(9);"
def sql(code):return json.loads(subprocess.check_output(['docker','exec','ekwl-migration-api','php','-r',prefix+code],text=True))
# Simulate all historical/staged/active tables, including parent/child FK order.
seed=r'''
$before=[];foreach(['ekwl_plan_records','ekwl_plan_daily','ekwl_fabric_cutting_info','ekwl_order_bank_raw','ekwl_sewing_input_output','ekwl_date_wise_production'] as $t)$before[$t]=Ekwl\run('SELECT COUNT(*) FROM '.Ekwl\ident($t))->fetchColumn();
foreach(Ekwl\slide22Tables() as $t){Ekwl\db()->exec('CREATE TABLE '.Ekwl\ident($t).' (id INT PRIMARY KEY,cells TEXT) ENGINE=InnoDB');Ekwl\run('INSERT INTO '.Ekwl\ident($t).' VALUES (1,?)',['private retired source']);}
foreach([['ekwl_rfd_rows','ekwl_rfd_uploads'],['ekwl_rfd_booking_rows','ekwl_rfd_booking_uploads'],['ekwl_rfd_daily_production_rows','ekwl_rfd_daily_production_uploads'],['ekwl_rfd_fabrics_details_rows','ekwl_rfd_fabrics_details_reports'],['ekwl_fabric_master_events','ekwl_fabric_master_identities'],['ekwl_fabric_master_aliases','ekwl_fabric_master_identities']] as [$child,$parent])Ekwl\db()->exec('ALTER TABLE '.Ekwl\ident($child).' ADD FOREIGN KEY(id) REFERENCES '.Ekwl\ident($parent).'(id)');
Ekwl\run("UPDATE ekwl_site_users SET permissions=JSON_SET(permissions,'$.slide_22',true)");
Ekwl\run("INSERT INTO ekwl_audit_log (action,target,metadata,created_at) VALUES ('color-map.approve','old','{\"from\":\"private source\"}',UTC_TIMESTAMP(6)),('snapshot.activate','completed_fabric_rows','{}',UTC_TIMESTAMP(6)),('fixture.keep','unrelated','{}',UTC_TIMESTAMP(6))");
Ekwl\db()->exec('CREATE TABLE fixture_retire_guard (id INT PRIMARY KEY,FOREIGN KEY(id) REFERENCES ekwl_rfd_uploads(id)) ENGINE=InnoDB');
$blocked=false;try{Ekwl\retireSlide22();}catch(Ekwl\ApiError $e){$blocked=$e->status===503;}
if(!$blocked||count(Ekwl\slide22Existing())!==14)throw new RuntimeException('External FK guard failed');
Ekwl\db()->exec('DROP TABLE fixture_retire_guard');
Ekwl\retireSlide22();Ekwl\retireSlide22();
$after=[];foreach(array_keys($before) as $t)$after[$t]=Ekwl\run('SELECT COUNT(*) FROM '.Ekwl\ident($t))->fetchColumn();
echo json_encode(['before'=>$before,'after'=>$after,'remaining'=>Ekwl\slide22Existing(),'permission'=>Ekwl\run("SELECT COUNT(*) FROM ekwl_site_users WHERE JSON_CONTAINS_PATH(permissions,'one','$.slide_22')")->fetchColumn(),'retired_audit'=>Ekwl\run("SELECT COUNT(*) FROM ekwl_audit_log WHERE action='color-map.approve' OR target='completed_fabric_rows'")->fetchColumn(),'unrelated_audit'=>Ekwl\run("SELECT COUNT(*) FROM ekwl_audit_log WHERE action='fixture.keep'")->fetchColumn()]);
'''
r=sql(seed);assert r['before']==r['after'] and r['remaining']==[] and not int(r['permission']) and not int(r['retired_audit']) and int(r['unrelated_audit'])==1,r
for route in ['rfd','rfd/booking','rfd/daily-cutting','rfd/converter','rfd/master-id','rfd/body-balance','rfd/fabrics-details']:c.call(route,{'action':'begin'},expected=410)
for kind in ['completedfabric','gantt-cutting']:c.call('reports/snapshot',{'kind':kind},expected=410)
c.query('completed_fabric_rows',expected=404)
for name in ['prepare_completed_fabric_upload','finalize_completed_fabric_upload']:c.call('rpc',{'name':name,'args':{}},expected=400)
assert sql("echo json_encode(Ekwl\\slide22Existing());")==[]
print('PASS all 14 retired SQL tables removed with FK enforcement, reruns safe, scoped audits/permissions cleared, unrelated sources preserved, old API/upload blocked')
