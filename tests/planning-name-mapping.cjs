const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
let saved=null,writes=0,permission=true,pending=null;
const fields=Object.fromEntries(['planning-buyer-mappings','planning-item-mappings','planning-mapping-msg','planning-mapping-settings','planning-sheet-name'].map(id=>[id,{value:'',textContent:'',open:false}]));
const c={SITE_SESSION_GENERATION:1,SITE_AUTH_USER:{id:'owner'},PLANNING_UPLOAD_BUSY:false,document:{getElementById:id=>fields[id]},siteHasPerm:()=>permission,requireSitePerm:()=>permission,sbMsg:(id,text)=>fields[id].textContent=text,dashboardStyle:v=>String(v).toUpperCase()==='T-SHIRT'?'T-Shirt':v,saveDashboardMasterSetting:async(key,value)=>{assert.equal(key,'planning_name_mapping_v1');writes++;saved=value;},SB:{from:()=>{const q={select:()=>q,eq:()=>q,maybeSingle:async()=>pending?await pending:{data:saved?{setting_value:saved}:null}};return q;}}};
vm.createContext(c);vm.runInContext(fs.readFileSync('planning-name-mapping.js','utf8'),c);
(async()=>{
 let rules=await c.loadPlanningNameMappings();assert.equal(rules.buyers.length,0);
 fields['planning-buyer-mappings'].value='Tommy = Tommy\nCK = CK\nBESTSELLER = Bestseller\nMarks and Spencer = M&S';fields['planning-item-mappings'].value='SINGLET = Tanktop';await c.savePlanningMappingEditor();assert.equal(writes,1);
 rules=await c.loadPlanningNameMappings();const rows=[{Buyer:'  BESTSELLER  ','Product Type':'SINGLET',Product:'T-SHIRT',EWO:'000123'},{Buyer:'CK','Product Type':'NEW UNMAPPED ITEM'}];c.applyPlanningNameMappings(rows,rules);assert.equal(rows[0].Buyer,'Bestseller');assert.equal(rows[0]['Product Type'],'Tanktop');assert.equal(rows[0].Product,'T-Shirt');assert.equal(rows[0].EWO,'000123');assert.equal(rows[1]['Product Type'],'NEW UNMAPPED ITEM');
 fields['planning-buyer-mappings'].value='Tommy = A\ntommy = B';await c.savePlanningMappingEditor();assert.equal(writes,1);assert.match(fields['planning-mapping-msg'].textContent,/Duplicate/);
 fields['planning-buyer-mappings'].value='Bad line';await c.savePlanningMappingEditor();assert.equal(writes,1);
 permission=false;await c.loadPlanningMappingEditor();assert.equal(fields['planning-buyer-mappings'].readOnly,true);await c.savePlanningMappingEditor();assert.equal(writes,1);
 permission=true;c.PLANNING_UPLOAD_BUSY=true;await c.savePlanningMappingEditor();assert.equal(writes,1);c.PLANNING_UPLOAD_BUSY=false;
 let resolve;pending=new Promise(r=>resolve=r);const loading=c.loadPlanningMappingEditor();c.SITE_SESSION_GENERATION++;fields['planning-buyer-mappings'].value='new session';resolve({data:{setting_value:saved}});await loading;assert.equal(fields['planning-buyer-mappings'].value,'new session');pending=null;
 saved='{invalid';await assert.rejects(()=>c.loadPlanningNameMappings(),/cannot be read/);
 c.resetPlanningMappingEditor();assert.equal(fields['planning-buyer-mappings'].value,'');
 console.log('PASS SQL-backed reusable Buyer/Item rules, case normalization, unknown names retained, permissions, upload/session fencing, invalid settings and duplicate rules');
})().catch(e=>{console.error(e);process.exitCode=1});
