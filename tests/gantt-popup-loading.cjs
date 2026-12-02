const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
let now=0,calls=[];
const c={console,Date:class extends Date{static now(){return now}},SITE_AUTH_USER:{id:'A'},SITE_SESSION_GENERATION:1,document:{addEventListener(){}},SB:{reportSnapshot:async(kind,{ewo})=>{calls.push({kind,ewo});return {data:{format:'report-rows-v1',kind,rows:kind==='gantt-orderbank'?[{EWO:ewo+'.0',GmtColor:'Blue',OrderQty:'12.50'},{EWO:ewo+' / 271995',GmtColor:'Blue',OrderQty:'999'}]:[{row_data:{EWO:ewo+'-FBR',Color:'Blue'}}],integrity:{complete:true,row_count:kind==='gantt-orderbank'?2:1}}}}}};
vm.createContext(c);
for(const file of ['gantt-stock.js','data-cache.js'])vm.runInContext(fs.readFileSync(__dirname+'/../'+file,'utf8'),c);
(async()=>{
 await Promise.all([c.loadGanttEwoSource('size','272657'),c.loadGanttEwoSource('size','272657.0')]);assert.equal(calls.length,1);
 assert.equal((await c.loadGanttEwoSource('orderbank','272657')).length,1,'mixed EWO rows are rejected by unchanged canonical matcher');
 assert.deepEqual(calls.map(x=>x.kind),['gantt-size','gantt-orderbank']);
 await c.loadGanttEwoSource('orderbank','272657');assert.equal(calls.length,2,'reopen uses source cache');
 c.invalidateEwoSources(['size']);await c.loadGanttEwoSource('size','272657');assert.equal(calls.length,3,'upload invalidates scoped cache');
 await c.loadVersionedData('snapshot:accessories',()=>[{row_data:{EWO:'272657',Color:'Blue'}},{row_data:{EWO:'271995'}}]);assert.equal((await c.loadGanttEwoSource('accessories','272657')).length,1);assert.equal(calls.length,3,'completed full snapshots are reused');
 let finishFull;const full=c.loadVersionedData('snapshot:size',()=>new Promise(resolve=>finishFull=resolve));await Promise.resolve();
 c.invalidateEwoSources(['size']);await c.loadGanttEwoSource('size','272657');assert.equal(calls.length,4,'pending full download does not delay scoped read');finishFull([]);await full;
 now+=60001;await c.loadGanttEwoSource('orderbank','272657');assert.equal(calls.length,5,'TTL refetches');
 c.SITE_AUTH_USER={id:'B'};c.SITE_SESSION_GENERATION++;await c.loadGanttEwoSource('orderbank','272657');assert.equal(calls.length,6,'cache belongs to current user/session');
 const prior=c.SB.reportSnapshot;let finish;c.SB.reportSnapshot=()=>new Promise(resolve=>finish=resolve);const pending=c.loadGanttEwoSource('orderbank','271995');await Promise.resolve();c.SITE_SESSION_GENERATION++;finish({data:{format:'report-rows-v1',kind:'gantt-orderbank',rows:[],integrity:{complete:true,row_count:0}}});await assert.rejects(pending,/superseded/);c.SB.reportSnapshot=prior;
 console.log('PASS scoped popup source requests, normalization parity, warm cache, upload/TTL/user invalidation, in-flight full-report isolation and late-response fences');
})().catch(e=>{console.error(e);process.exitCode=1});
