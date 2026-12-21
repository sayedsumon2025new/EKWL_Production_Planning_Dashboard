const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const context={document:{getElementById(){return null;}},setTimeout:fn=>fn(),SB:null};
vm.createContext(context);vm.runInContext(fs.readFileSync('planning-upload.js','utf8'),context);
const stored=new Map();let calls=0,fail=true;
context.SB={from(){return {insert(rows){return {async select(){calls++;const data=rows.map(r=>{const key=r.source_row;if(stored.has(key))assert.equal(stored.get(key).value,r.value);else stored.set(key,{...r,id:stored.size+1});return stored.get(key);});if(fail){fail=false;return {error:{status:500,message:'Lost committed response'}};}return {data};}};}};}};
(async()=>{
 const rows=Array.from({length:100},(_,i)=>({source_row:i+2,value:i}));
 const out=await context.planningWriteRows('plan_records',rows,'id',()=>true);
 assert.equal(stored.size,100);assert.equal(out.length,100);assert.equal(calls,3);assert.deepEqual(Array.from(out,r=>r.id),Array.from({length:100},(_,i)=>i+1));
 for(const status of [400,403,409,429]){calls=0;context.SB.from=()=>({insert:()=>({select:async()=>{calls++;return {error:{status,message:'Permanent or rate limited'}};}})});await assert.rejects(()=>context.planningWriteRows('plan_daily',rows,'id',()=>true));assert.equal(calls,1);}
 calls=0;context.SB.from=()=>({insert:()=>({select:async()=>{calls++;return {error:{status:500}};}})});
 await assert.rejects(()=>context.planningWriteRows('plan_daily',[rows[0]],'id',()=>true));assert.equal(calls,3);
 await assert.rejects(()=>context.planningWriteRows('plan_daily',rows,'id',()=>false),/Session changed/);assert.equal(calls,3);
 let active=true;context.SB.from=()=>({insert:()=>({select:async()=>{active=false;return {data:rows};}})});await assert.rejects(()=>context.planningWriteRows('plan_daily',rows,'id',()=>active),/Session changed/);
 let completed=false;calls=0;context.SB.from=()=>({update:()=>({eq:async()=>{calls++;if(!completed){completed=true;return {error:{status:500}};}return {data:[]};}})});await context.planningComplete('id',()=>true);assert.equal(calls,2);
 assert.throws(()=>context.validatePlanningUpload([{}],['date']),/required columns/);
 assert.throws(()=>context.validatePlanningUpload([{Buyer:'B','Line #':'1',EWO:'1',Criteria:'Total',Total:1}],['date']),/No usable/);
 context.validatePlanningUpload([{Buyer:'B','Line #':'1',EWO:'001',Criteria:'Plan/Day',Total:1}],['date']);
 console.log('PASS committed-response recovery preserves identities; bounded retries, rate limits, permissions, activation retry, session fencing and CSV preflight');
})().catch(e=>{console.error(e);process.exitCode=1});
