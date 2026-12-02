"""Synthetic Completed Fabric snapshot checks on the isolated localhost runtime."""
from client import *
assert BASE.startswith('http://127.0.0.1:18080/')
auth=json.loads(Path(sys.argv[1]).read_text());c=Client();c.login(auth['email'],auth['password'])
headers=['EWO','Color','Order Qty (PCS)','Body Booking KG','Body Receive KG','Balance KG','Receive %','Status','Matching Type','EWO Status']
values=['001234',' Blue, Navy ','100','12.50','1.20','','9.600000000000001','Short','Exact Match','Open']
assert c.call('rpc',{'name':'prepare_completed_fabric_upload'})['data']['status']=='READY'
def stage(label):
 token=str(uuid.uuid4());rows=[dict(zip(headers,values),batch_id=token,source_row_no=i+2,file_name=label) for i in range(3)]
 c.query('completed_fabric_rows',op='insert',rows=rows)
 c.query('completed_fabric_rows',op='insert',rows=rows) # identical retry is idempotent
 bad=[dict(rows[0],Color='changed')]
 c.query('completed_fabric_rows',op='insert',rows=bad,expected=409)
 return token,rows
def finalize(token,label,n,expected=200):return c.call('rpc',{'name':'finalize_completed_fabric_upload','args':{'p_batch_id':token,'p_expected_rows':n,'p_file_name':label}},expected=expected)
token,rows=stage('first.csv');finalize(token,'first.csv',3)
saved=c.call('reports/snapshot',{'kind':'completedfabric'})['data'];assert saved['integrity']['row_count']==3
assert [[r[h] for h in headers] for r in saved['rows']]==[values]*3
second,_=stage('second.csv');finalize(second,'second.csv',4,409)
assert c.call('reports/snapshot',{'kind':'completedfabric'})['data']['rows']==saved['rows']
finalize(second,'second.csv',3)
latest=c.call('reports/snapshot',{'kind':'completedfabric'})['data'];assert len(latest['rows'])==3 and all(r['file_name']=='second.csv' for r in latest['rows'])
assert len(c.query('completed_fabric_rows',filters=[['eq','batch_id',token]])['data'])==3
email='completed-'+secrets.token_hex(5)+'@fixture.invalid';password='Fixture-'+secrets.token_hex(12)
c.call('users',{'action':'create','email':email,'password':password,'role':'user','status':'active','permissions':{'slide_22':True}})
reader=Client();reader.login(email,password)
assert reader.call('reports/snapshot',{'kind':'completedfabric'})['data']['integrity']['row_count']==3
reader.call('rpc',{'name':'prepare_completed_fabric_upload'},expected=403)
reader.call('rpc',{'name':'finalize_completed_fabric_upload','args':{'p_batch_id':second,'p_expected_rows':3,'p_file_name':'second.csv'}},expected=403)
reader.query('completed_fabric_rows',op='insert',rows=rows,expected=403)
Client().call('reports/snapshot',{'kind':'completedfabric'},expected=401)
print('PASS Completed Fabric SQL setup, exact cells, retry audit, incomplete activation, retained history and read/write permissions')
