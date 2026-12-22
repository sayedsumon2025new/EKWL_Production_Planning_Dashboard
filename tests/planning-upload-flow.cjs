const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const file={name:'Plan.csv'},dom={'sb-csv-file':{files:[file]},'sb-planning-id':{value:'P01'},'sb-progress':{},'sb-upload-msg':{},'planning-upload-button':{},'planning-upload-fresh':{hidden:true}};
let meta=0,refreshes=0,failDaily=true,failRefresh=true,stopDaily=false;
const main=fs.readFileSync('dashboard-main.js','utf8');const fn=main.slice(main.indexOf('async function uploadNewPlan('),main.indexOf('async function refreshDashboardAfterSuccessfulUpload('));
const stage={id:'stage-id',status:'processing'},records=new Map(),cells=new Map();
const rows=Array.from({length:205},(_,i)=>({'Buyer':'Buyer','Line #':'1',EWO:'00123',Criteria:'Plan/Day',Total:'2','2026-12-01':'1','2026-12-02':'1'}));
const context={document:{getElementById:id=>dom[id]},setTimeout:()=>0,console:{error(){},warn(){}},crypto:{randomUUID:()=>stage.id},SITE_SESSION_GENERATION:1,SITE_AUTH_USER:{id:'owner'},loadPlanningNameMappings:async()=>({buyers:[],items:[]}),applyPlanningNameMappings(){},requireSitePerm:()=>true,refreshSbAuth:async()=>({id:'owner'}),getPlanningMonthValue:()=> '2026-12',parseRawPlanFile:async()=>({rows,dateFields:['2026-12-01','2026-12-02']}),rawHeaderDate:x=>x,planningCsvDate:()=>null,csvNum:x=>x==null?null:Number(x),csvChunks:function*(rows,n){for(let i=0;i<rows.length;i+=n)yield rows.slice(i,i+n);},sbMsg:(id,msg)=>dom[id].textContent=msg,closeUploadModal(){},refreshDashboardAfterSuccessfulUpload:async(source,options)=>{assert.equal(options.planUploadId,stage.id);refreshes++;if(failRefresh){failRefresh=false;throw Error('Refresh unavailable');}}};
context.SB={storage:{from:()=>({upload:async()=>({})})},from(table){let op='select',data,single=false;const q={select(){return q;},eq(){return q;},maybeSingle(){single=true;return q;},order(){return q;},limit(){return q;},single(){return q;},insert(r){op='insert';data=r;return q;},update(v){op='update';return q;},then(resolve,reject){return Promise.resolve().then(()=>{
 if(table==='plan_uploads'){if(op==='insert'){meta++;return {data:{id:stage.id}};}if(op==='update'){stage.status='complete';return {data:[]};}return {data:single?{...stage,uploaded_by:'owner'}:meta&&stage.status==='processing'?[stage]:[]};}
 if(table==='plan_daily'&&stopDaily)return {error:{status:429,message:'Rate limited'}};
 const map=table==='plan_records'?records:cells;
 const out=data.map(r=>{const key=table==='plan_records'?r.source_row:r.record_id+':'+r.plan_date;if(map.has(key))assert.deepEqual({...map.get(key),id:undefined},{...r,id:undefined});else map.set(key,{...r,id:String(map.size+1)});return map.get(key);});
 if(table==='plan_daily'&&failDaily){failDaily=false;return {error:{status:500,message:'Lost committed response'}};}return {data:out};
 }).then(resolve,reject);}};return q;}};
vm.createContext(context);vm.runInContext(fs.readFileSync('planning-upload.js','utf8')+'\n'+fn,context);
(async()=>{await Promise.all([context.uploadNewPlan(),context.uploadNewPlan()]);assert.equal(meta,1);assert.equal(records.size,205);assert.equal(cells.size,410);assert.equal(stage.status,'complete');assert.match(dom['sb-upload-msg'].textContent,/Plan saved; dashboard refresh failed/);assert.equal(dom['planning-upload-button'].disabled,false);
 await context.uploadNewPlan();assert.equal(meta,1);assert.equal(refreshes,2);assert.match(dom['sb-upload-msg'].textContent,/reloaded successfully/);
 vm.runInContext('PLANNING_UPLOAD_RECOVERY.complete=false',context);await context.uploadNewPlan();assert.equal(meta,1);assert.equal(refreshes,3);
 context.resetPlanningUpload();assert.equal(dom['sb-csv-file'].value,'');stage.status='processing';cells.clear();stopDaily=true;await context.uploadNewPlan();assert.equal(meta,1);assert.equal(cells.size,0);assert.match(dom['sb-upload-msg'].textContent,/Retry the same CSV/);assert.equal(dom['planning-upload-fresh'].hidden,false);
 stopDaily=false;await context.uploadNewPlan();assert.equal(meta,1);assert.equal(cells.size,410);assert.equal(stage.status,'complete');
 console.log('PASS full upload streams daily batches, guards double clicks, recovers unknown commits and reloads already saved plans without duplicate metadata');
})().catch(e=>{console.error(e);process.exitCode=1});
