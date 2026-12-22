"""The existing master-settings table stores reusable factory-wide rules."""
from client import *
auth=json.loads(Path(sys.argv[1]).read_text());admin=Client();admin.login(auth['email'],auth['password']);key='planning_name_mapping_v1'
rules={'sheet':'Plan','buyers':[['Tommy','Tommy'],['CK','CK'],['BESTSELLER','Bestseller']],'items':[['SINGLET','Tanktop']]}
admin.query('dashboard_master_settings',op='upsert',rows=[{'setting_key':key,'setting_value':json.dumps(rules)}])
reader=Client();reader.login(auth['email'],auth['password'])
saved=reader.query('dashboard_master_settings',filters=[['eq','setting_key',key]],single='required')['data'];assert json.loads(saved['setting_value'])==rules
password='Fixture-'+secrets.token_hex(12);email='plan-uploader@fixture.invalid';admin.call('users',{'action':'create','email':email,'password':password,'role':'user','status':'active','permissions':{'planning_upload':True}})
uploader=Client();uploader.login(email,password);assert json.loads(uploader.query('dashboard_master_settings',filters=[['eq','setting_key',key]],single='required')['data']['setting_value'])==rules
uploader.query('dashboard_master_settings',op='upsert',rows=[{'setting_key':key,'setting_value':'{}'}],expected=403)
assert json.loads(reader.query('dashboard_master_settings',filters=[['eq','setting_key',key]],single='required')['data']['setting_value'])==rules
print('PASS permanent mapping survives independent sessions, applies to uploaders and remains editable only with settings permission')
