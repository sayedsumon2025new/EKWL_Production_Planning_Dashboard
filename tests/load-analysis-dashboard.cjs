const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),context={};vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'load-analysis-dashboard.js'),'utf8')+';this.h=LA_DASHBOARD;',context);
const h=context.h;
assert.equal(h.sum([null,2,3]),5);assert.equal(h.sum([null]),null);assert.equal(h.avg([0,null,4]),2);assert.equal(h.ratio(0,0),null);
assert.equal(h.weeks([{date:'2026-11-27',target:2,plan:1,forecast:0,loss:2},{date:'2026-11-28',target:2,plan:1,forecast:null,loss:null}]).length,2);
const groups=h.group([{buyer:'A',plan:3,forecast:1},{buyer:'A',plan:4,forecast:null},{buyer:'',plan:0,forecast:0}],'buyer');
assert.equal(groups[0].plan,7);assert.equal(groups[0].forecast,1);assert.equal(groups[1].name,'Unmapped');
console.log('PASS dashboard null/zero semantics, Saturday week boundaries and buyer aggregation');
