"""Isolated MySQL: Completed-primary summary, strict pairs and manual mapping."""
from client import *
import hashlib,subprocess
assert BASE.startswith('http://127.0.0.1:18080/')
auth=json.loads(Path(sys.argv[1]).read_text());c=Client();c.login(auth['email'],auth['password']);MODEL='body-fabric-balance-v2-completed'
def summary(client=c,expected=200):return client.call('rfd/body-balance',{'action':'read','model':MODEL},expected=expected).get('data')
assert summary()['rows']==[] # No fallback to receipt/fabric rows.
def upload(route,rows):
 h=c.call(route,{'action':'read'})['data']['headers'];assert all(len(r)==len(h) for r in rows)
 token=c.call(route,{'action':'begin','file_name':'body-fixture.csv','headers':h,'expected_rows':len(rows),'file_sha256':hashlib.sha256(json.dumps(rows).encode()).hexdigest()})['data']['id']
 c.call(route,{'action':'chunk','id':token,'start_row':2,'rows':rows});c.call(route,{'action':'finalize','id':token})
body=['2026-11-02','Textile','273099','','','','Black','Body','Jersey','Cotton','Carhartt','','','','790','0','0','1','','','','']
mesh=body.copy();mesh[8]='Mesh';mesh[14]='10'
blue=body.copy();blue[6]='Blue';blue[14]='40'
other=body.copy();other[2]='273100';other[14]='4000'
upload('rfd',[body,mesh,blue,other])
book=['273099','BODY-01','Carhartt','Team','Supplier','Jersey','Cotton','Black','180','72','KG','900','']
meshbook=book.copy();meshbook[1]='MESH-01';meshbook[5]='Mesh';meshbook[11]='100'
bluebook=book.copy();bluebook[7]='Blue';bluebook[11]='100'
otherbook=book.copy();otherbook[0]='273100';otherbook[11]='2000'
upload('rfd/booking',[book,meshbook,bluebook,otherbook])
cut=['2026-11-02','Carhartt','Team','273099','Style','Company','Black']+['0']*18;cut[9]='3000'
old=cut.copy();old[0]='2026-11-01';old[9]='1000'
bluecut=cut.copy();bluecut[6]='Blue';bluecut[9]='1000'
othercut=cut.copy();othercut[3]='273100';othercut[9]='1000'
upload('rfd/daily-cutting',[old,cut,bluecut,othercut])
bank=[{'EWO':'273099','GmtColor':'Black','OrderQty':'5000','Buyer':'Carhartt'},{'EWO':'273099','GmtColor':'Blue','OrderQty':'2000','Buyer':'Blue Buyer'},{'EWO':'273100','GmtColor':'Black','OrderQty':'10000','Buyer':'Other Buyer'}]
token=str(uuid.uuid4());c.query('order_bank_import_rows',op='insert',rows=[{'upload_token':token,'source_row_no':i+1,'source_data':r} for i,r in enumerate(bank)])
c.call('rpc',{'name':'finalize_order_bank_import','args':{'p_upload_token':token,'p_expected_rows':len(bank),'p_file_name':'bank.csv','p_source_columns':list(bank[0])}})
H=['EWO','Color','Order Qty (PCS)','Body Booking KG','Body Receive KG','Balance KG','Receive %','Status','Matching Type','EWO Status']
base=[['273099','Black','5000','1000','800','200','80','Short','Exact Match','Running'],['273099','Blue','2000','100','40','60','40','Short','Exact Match','Running'],['273100','Black','10000','2000','4000','-2000','200','Excess','Exact Match','Running']]
def completed(rows,activate=True):
 c.call('rpc',{'name':'prepare_completed_fabric_upload'});batch=str(uuid.uuid4());c.query('completed_fabric_rows',op='insert',rows=[dict(zip(H,r),batch_id=batch,source_row_no=i+2,file_name='Completed.csv') for i,r in enumerate(rows)])
 if activate:c.call('rpc',{'name':'finalize_completed_fabric_upload','args':{'p_batch_id':batch,'p_expected_rows':len(rows),'p_file_name':'Completed.csv'}})
 return batch
completed(base);out=summary();assert len(out['rows'])==3 and len(out['headers'])==20
by={r[0]+'|'+r[2]:r for r in out['rows']}
assert by['273099|Black'][12:15]==['200','1000','0'] # Mesh limits capacity despite pooled stock.
assert by['273099|Blue'][12]=='-10' and by['273100|Black'][12]=='3800'
assert by['273099|Blue'][1]=='Blue Buyer' and by['273100|Black'][1]=='Other Buyer'
assert by['273099|Black'][8:10]==['3000','2026-11-02']
assert len(out['evidence'][0]['detail_indices'])==2 and out['integrity']['source_row_count']==3
snapshot={route:c.call(route,{'action':'read'})['data']['rows'] for route in ['rfd','rfd/booking','rfd/daily-cutting']}
# A staged file never becomes the source, and reading calculations never mutates data.
completed([base[0]],False);assert summary()['digest']==out['digest']
assert {route:c.call(route,{'action':'read'})['data']['rows'] for route in snapshot}==snapshot
changed=[r.copy() for r in base];changed[0][1]='C. Navy';changed[0][8]='Needs Review';completed(changed)
before=summary();assert before['rows'][0][12]=='—'
review=c.call('rfd/converter',{'action':'refresh'})['data'];issue=next(r for r in review['issues'] if 'completed' in r['review_sources']);assert issue['editable'][0]['source']=='completed'
c.call('rfd/converter',{'action':'approve','ewo':'273099','source':'completed','from_color':'Blue','to_color':'Black','confirmed':True,'expected_digest':review['integrity']['digest']},expected=409)
c.call('rfd/converter',{'action':'approve','ewo':'273100','source':'completed','from_color':'C. Navy','to_color':'Black','confirmed':True,'expected_digest':review['integrity']['digest']},expected=409)
result=c.call('rfd/converter',{'action':'approve','ewo':'273099','source':'completed','from_color':'C. Navy','to_color':'Black','confirmed':True,'expected_digest':review['integrity']['digest']})['data']
resolved=summary();assert resolved['rows'][0][2]=='Black' and resolved['rows'][0][12]=='200' and resolved['rows'][1][2]=='Blue'
assert resolved['evidence'][0]['completed_source']['rows'][0]['v'][1]=='C. Navy'
assert {route:c.call(route,{'action':'read'})['data']['rows'] for route in snapshot}==snapshot
mapping=next(m for m in result['mappings'] if m['source_name']=='completed')
c.call('rfd/converter',{'action':'revoke','id':mapping['id'],'expected_digest':result['integrity']['digest']});assert summary()['rows'][0][12]=='—'
batch=completed([base[0],base[0]]);duplicate=summary();assert len(duplicate['rows'])==1 and duplicate['rows'][0][3]=='—' and duplicate['rows'][0][19]=='Needs review'
# Read-only users keep report access; approval and mutation remain Admin-only.
email='body-'+secrets.token_hex(5)+'@fixture.invalid';password='Fixture-'+secrets.token_hex(12)
c.call('users',{'action':'create','email':email,'password':password,'role':'user','status':'active','permissions':{'slide_22':True}})
reader=Client();reader.login(email,password);assert summary(reader)['rows']==duplicate['rows'];reader.call('rfd/body-balance',{'action':'write','model':MODEL},expected=403)
reader.call('rfd/converter',{'action':'approve','source':'completed'},expected=403)
reader.query('completed_fabric_rows',op='insert',rows=[dict(zip(H,base[0]),batch_id=str(uuid.uuid4()),source_row_no=2,file_name='blocked.csv')],expected=403)
Client().call('rfd/body-balance',{'action':'read','model':MODEL},expected=401)
# Only a local, named fixture DB may be altered for the integrity rejection test.
prefix="require '/app/backend/src/bootstrap.php';if(Ekwl\\config()['environment']!=='staging'||!str_contains(Ekwl\\config()['dsn'],'dbname=ekwl_test_'))exit(9);"
code="Ekwl\\run('UPDATE ekwl_completed_fabric_rows SET is_active=0 WHERE batch_id=? AND source_row_no=3',["+repr(batch)+"]);"
subprocess.run(['docker','exec','ekwl-migration-api','php','-r',prefix+code],check=True)
summary(expected=409)
code="Ekwl\\run('UPDATE ekwl_completed_fabric_rows SET is_active=1 WHERE batch_id=? AND source_row_no=3',["+repr(batch)+"]);"
subprocess.run(['docker','exec','ekwl-migration-api','php','-r',prefix+code],check=True)
# Finish with a normal report so the live browser test can inspect real values.
completed(base)
print('PASS Completed-primary SQL snapshot, EWO+Color isolation, limiting-fabric cuttable, source immutability, manual scoped approvals/revocation, duplicate quarantine, staging/audit integrity and permissions')
