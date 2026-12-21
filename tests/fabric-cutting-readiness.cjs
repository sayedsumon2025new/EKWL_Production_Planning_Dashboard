const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context={document:{addEventListener(){},getElementById(){return null}},TextEncoder,console};vm.createContext(context);
const em=fs.readFileSync('embellishment-module.js','utf8');vm.runInContext(em.slice(em.indexOf('function parseEmbellishmentRecords'),em.indexOf('function emDateTime')),context);
vm.runInContext(fs.readFileSync('fabric-cutting-readiness.js','utf8')+'\nescapeValue=value=>fcrEscape(value);getHeaders=()=>FCR_HEADERS;getRows=()=>FCR_ROWS;setRows=r=>{FCR_ROWS=r;FCR_FILTERED=r.map((_,i)=>i)};',context);
const h=JSON.parse(JSON.stringify(context.getHeaders())),row=h.map(()=>''),quote=r=>r.map(v=>'"'+v.replace(/"/g,'""')+'"').join(',');row[0]='001234';row[1]=' Buyer ';row[3]='Blue, White';row[4]='00012.00';row[7]='0.123400';row[13]='<img onerror="bad()">\nReview';row[26]='';
const csv='\uFEFF'+[h,row,row].map(quote).join('\r\n')+'\r\n';assert.deepEqual(JSON.parse(JSON.stringify(context.parseFabricReadinessCSV(csv))),[row,row]);
context.setRows([row,row]);assert.deepEqual(JSON.parse(JSON.stringify(context.parseFabricReadinessCSV(context.fabricReadinessCSV()))),[row,row]);
assert.throws(()=>context.parseFabricReadinessCSV(csv.replace('Booking KG','Other KG')),/27/);assert.throws(()=>context.parseFabricReadinessCSV(quote(h)+'\n'+quote(row.slice(0,26))),/27/);
assert.throws(()=>context.parseFabricReadinessCSV(quote(h)+'\n"unfinished'),/Unclosed/);
assert.equal(context.escapeValue('<script>"&'), '&lt;script&gt;&quot;&amp;');
const valid={headers:h,report:{id:'batch',expected_rows:2,received_rows:2},rows:[row,row],integrity:{complete:true,row_count:2,batch_id:'batch'}};assert.equal(context.verifyFabricReadiness(valid),valid);
for(const mutate of [d=>d.integrity.complete=false,d=>d.integrity.batch_id='wrong',d=>d.report.received_rows=1,d=>d.rows[0][0]=123,d=>d.report=null]){const d=structuredClone(valid);mutate(d);assert.throws(()=>context.verifyFabricReadiness(d));}
if(process.argv[2]){const actual=context.parseFabricReadinessCSV(fs.readFileSync(process.argv[2],'utf8'));assert.equal(actual.length,679);assert.equal(actual[28][0],'270911');assert.equal(actual[28][3],'Black');assert.equal(actual[28][4],'10887.0');assert.equal(actual[28][9],'11044');console.log('PASS supplied 679-row CSV, 27 exact headings, 270911 Black values preserved');}
console.log('PASS lossless 27-column CSV, duplicate/order/blank/zero/whitespace/multiline preservation, export round-trip, escaped HTML and batch/count/type rejection');
