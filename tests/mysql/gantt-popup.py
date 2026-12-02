"""Synthetic popup snapshot projection/normalization/permission regression."""
from client import *
import re
assert BASE.startswith('http://127.0.0.1:18080/')
auth=json.loads(Path(sys.argv[1]).read_text());c=Client();c.login(auth['email'],auth['password'])
ids=['272657','272657.0','272657-FBR',' 272657 ','272657 / 272657']
source=[ids[i%5] for i in range(1003)]+['272657 / 271995']+['271995']*3000+['Legacy_A%1.0','Legacy_AB1']
for table,finalize in [('size_set_rows','finalize_size_set_upload'),('accessories_rows','finalize_accessories_upload')]:
 token=str(uuid.uuid4());rows=[{'batch_id':token,'source_row_no':i+2,'file_name':'popup.csv','row_data':{'EWO':ewo,'Color':'Blue','PSD':'2026-12-02','Next Action to Do\n(What)':'Approved','Sewing Trims Pending Stts':'Ready','unrelated_detail':'x'*300},**({'report_date':'2026-12-02'} if table=='accessories_rows' else {})} for i,ewo in enumerate(source)]
 for offset in range(0,len(rows),250):c.query(table,op='insert',rows=rows[offset:offset+250])
 c.call('rpc',{'name':finalize,'args':{'p_batch_id':token,'p_expected_rows':len(rows),'p_file_name':'popup.csv'}})
token=str(uuid.uuid4());rows=[{'upload_token':token,'source_row_no':i+1,'source_data':{'EWO':ewo,'GmtColor':'Blue','OrderQty':'12.50','Unrelated':'x'*300}} for i,ewo in enumerate(source)]
for offset in range(0,len(rows),250):c.query('order_bank_import_rows',op='insert',rows=rows[offset:offset+250])
c.call('rpc',{'name':'finalize_order_bank_import','args':{'p_upload_token':token,'p_expected_rows':len(rows),'p_file_name':'popup-bank.csv','p_source_columns':['EWO','GmtColor','OrderQty','Unrelated']}})
for kind in ['size','accessories','orderbank']:
 data=c.call('reports/snapshot',{'kind':'gantt-'+kind,'ewo':'272657'})['data']
 assert data['integrity']=={'complete':True,'row_count':1004},data['integrity']
 assert len(data['rows'])==1004 # More than the ordinary page cap; one consistent stream.
 assert all(set(r)==({'EWO','GmtColor','OrderQty'} if kind=='orderbank' else {'row_data'}) for r in data['rows'])
 values=[r['EWO'] if kind=='orderbank' else r['row_data']['EWO'] for r in data['rows']]
 assert values==source[:1004] and len([s for s in values if len(set(re.findall(r'(?<!\d)\d{6}(?!\d)',s)))==1])==1003
 if kind=='orderbank':assert len(json.dumps(data))<len(json.dumps(c.call('reports/snapshot',{'kind':'orderbank'})['data']))/10
 legacy=c.call('reports/snapshot',{'kind':'gantt-'+kind,'ewo':'LEGACY_A%1'})['data'];assert legacy['integrity']['row_count']==1
 for bad in ['',None,[]]:c.call('reports/snapshot',{'kind':'gantt-'+kind,'ewo':bad},expected=400)
 assert c.call('reports/snapshot',{'kind':'gantt-'+kind,'ewo':"x%' OR 1=1 --"})['data']['rows']==[]
email='popup-'+secrets.token_hex(5)+'@fixture.invalid';password='Fixture-'+secrets.token_hex(12)
c.call('users',{'action':'create','email':email,'password':password,'role':'user','status':'active','permissions':{}})
limited=Client();limited.login(email,password)
for kind in ['size','accessories','orderbank']:
 limited.call('reports/snapshot',{'kind':'gantt-'+kind,'ewo':'272657'},expected=403)
 Client().call('reports/snapshot',{'kind':'gantt-'+kind,'ewo':'272657'},expected=401)
print('PASS popup SQL: 4006 source rows become 1004 candidates without paging; canonical/suffix/mixed matching, narrow columns, >90% Order Bank payload reduction, invalid IDs and source permissions')
