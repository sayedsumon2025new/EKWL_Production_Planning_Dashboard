const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const main=fs.readFileSync(__dirname+'/../dashboard-main.js','utf8');
const parser=main.slice(main.indexOf('function parseRecords('),main.indexOf('\nfunction chassisOf'));
const elements=new Map();const node=id=>{if(!elements.has(id))elements.set(id,{value:'',textContent:'',innerHTML:'',disabled:false});return elements.get(id)};
const calls=[];let staged=[],fail=false;
const ctx={console,crypto:require('node:crypto').webcrypto,document:{getElementById:node},SITE_AUTH_USER:{id:'admin'},SITE_SESSION_GENERATION:1,canAccessSlide:()=>true,siteIsAdmin:()=>true,esc:s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
 SB:{from(table){assert.equal(table,'completed_fabric_rows');return {insert:async rows=>{calls.push(rows);if(fail)return {error:{message:'simulated chunk failure'}};staged.push(...rows);return {error:null}}}},rpc:async(name,args)=>{if(name==='prepare_completed_fabric_upload')return {data:{status:'READY'}};assert.equal(name,'finalize_completed_fabric_upload');assert.equal(args.p_expected_rows,staged.length);calls.push('finalize');return {data:{status:'SUCCESS',uploaded_rows:staged.length}}}},
 refreshDashboardAfterSuccessfulUpload:async source=>{assert.equal(source,'completedfabric');calls.push('refresh')},loadActiveModuleRows:async()=>staged};
vm.createContext(ctx);vm.runInContext(parser+fs.readFileSync(__dirname+'/../completed-fabric-module.js','utf8'),ctx);
const headers=vm.runInContext('CF_HEADERS.join(",")',ctx);
const csv=headers+'\r\n00123,"Blue, Navy",100,12.50,1.20,,9.600000000000001,Short,Exact Match,Open\r\n';
(async()=>{
 for(const [h,v,expected] of [['Body Receive KG','325.3','325'],['Balance KG','-9.300000000000011','-9'],['Receive %','102.94303797468353','103%'],['Receive %','0','0%'],['Receive %','',''],['Balance KG','-0.1','0'],['Order Qty (PCS)','1562','1,562'],['EWO','00123','00123']])assert.equal(ctx.completedFabricDisplayValue(h,v),expected);
 const rows=ctx.parseCompletedFabricCSV('\uFEFF'+csv);assert.equal(rows[0].EWO,'00123');assert.equal(rows[0].Color,'Blue, Navy');assert.equal(rows[0]['Balance KG'],'');assert.equal(rows[0]['Receive %'],'9.600000000000001');
 for(const bad of [headers,headers+'\n'+','.repeat(9),headers+'\na,b',headers.replace('Color','Wrong')+'\na,b',csv+'"bad'])assert.throws(()=>ctx.parseCompletedFabricCSV(bad));
 const file={name:'fixture.csv',text:async()=>csv};node('cf-file').files=[file];await ctx.previewCompletedFabricFile();assert.match(node('cf-upload-msg').textContent,/Local preview/);
 const raw=process.argv[2]?fs.readFileSync(process.argv[2],'utf8'):headers+'\n'+Array.from({length:660},(_,i)=>'00'+i+',Blue,100,12.50,1.20,,9.600000000000001,'+(i<196?'Short':'Excess')+',Exact Match,Open').join('\n');
 const sourceRows=ctx.parseCompletedFabricCSV(raw);assert.equal(sourceRows.length,660);assert.equal(sourceRows.filter(r=>r.Status==='Short').length,196);
 node('cf-file').files=[{name:'Completed Fabric Database.csv',text:async()=>raw}];await ctx.uploadCompletedFabricFile();
 assert.equal(calls.filter(Array.isArray).length,5);assert.deepEqual(JSON.parse(JSON.stringify(staged.map(r=>Object.fromEntries(Object.keys(sourceRows[0]).map(k=>[k,r[k]]))))),JSON.parse(JSON.stringify(sourceRows)));
 assert.deepEqual(calls.slice(-2),['finalize','refresh']);assert.match(node('cf-upload-msg').textContent,/660 rows verified/);
 fail=true;calls.length=0;await ctx.uploadCompletedFabricFile();assert.equal(calls.includes('finalize'),false);assert.equal(node('cf-upload-btn').disabled,false);assert.match(node('cf-upload-msg').textContent,/not activated/);
 ctx.siteIsAdmin=()=>false;calls.length=0;await ctx.uploadCompletedFabricFile();assert.equal(calls.length,0);
 console.log('PASS source precision/blanks/leading zeros, malformed CSV rejection, 660 rows, chunked upload, activation/refresh, failed-chunk and admin guards');
})().catch(e=>{console.error(e);process.exitCode=1});
