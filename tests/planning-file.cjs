const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),XLSX=require('../xlsx.full.min.js');
const main=fs.readFileSync('dashboard-main.js','utf8');function fn(name){const start=main.search(new RegExp('^(?:async )?function '+name+'\\(','m'));return main.slice(start,main.indexOf('\n}',start)+2);}
const c={XLSX};vm.createContext(c);vm.runInContext(main.slice(main.indexOf('function validDate('),main.indexOf('\nfunction parseRecords(')),c);
for(const name of ['parseRecords','csvDate','parseRawPlanFile','dashboardStyle'])vm.runInContext(fn(name),c);
vm.runInContext(main.slice(main.indexOf('function rawDateHeader('),main.indexOf('\nasync function refreshSbAuth(')),c);
vm.runInContext(fs.readFileSync('planning-file.js','utf8')+fs.readFileSync('planning-name-mapping.js','utf8'),c);
const header=['Buyer Name','Line#','EWO No','Item Name','Criteria','Total','PSD',46375,46376];
const sheet=()=>{const s=XLSX.utils.aoa_to_sheet([header,['Tommy',1,123,'T-SHIRT','Plan/Day',3,46375,1,2]]);s.H1.z=s.I1.z='dd-mmm-yyyy';s.G2.z='dd/mm/yyyy';s.C2.z='000000';return s;};
function file(sheets,props={}){const w=XLSX.utils.book_new();for(const [name,s] of Object.entries(sheets))XLSX.utils.book_append_sheet(w,s,name);w.Workbook={WBProps:props};const buffer=XLSX.write(w,{type:'buffer',bookType:'xlsx'});return {name:'Plan.csv.xlsx',arrayBuffer:async()=>buffer};}
(async()=>{
 let parsed=await c.parseRawPlanFile(file({Notes:XLSX.utils.aoa_to_sheet([['keep this tab']]),'Monthly Plan':sheet()}));
 assert.equal(parsed.rows[0]['Line #'],'1');assert.equal(parsed.rows[0].EWO,'000123');assert.equal(parsed.rows[0]['Product Type'],'T-SHIRT');assert.equal(parsed.rows[0].PSD,'2026-12-19');assert.equal(parsed.dateFields.length,2);
 const reordered=' item name ,ewo, Buyer Name ,line no,criteria,total,2026-12-19\nPOLO,0001,CK,7,Plan/Day,2,2';parsed=await c.parseRawPlanFile({name:'plan.csv',text:async()=>reordered});assert.equal(parsed.rows[0].EWO,'0001');assert.equal(parsed.rows[0]['Line #'],'7');
 await assert.rejects(()=>c.parseRawPlanFile({text:async()=>reordered.replace('item name','Line#')}),/Duplicate CSV header/);
 await assert.rejects(()=>c.parseRawPlanFile(file({A:sheet(),B:sheet()})),/Several planning sheets/);
 await c.parseRawPlanFile(file({A:sheet(),Plan:sheet()}));
 await c.parseRawPlanFile(file({A:sheet(),B:sheet()}),{sheetName:'B'});
 const unrelated=XLSX.utils.aoa_to_sheet([['Other calculations']]);unrelated.A2={t:'e',v:7};await c.parseRawPlanFile(file({Notes:unrelated,Plan:sheet()}));
 const title=sheet();XLSX.utils.sheet_add_aoa(title,[['December plan'],header,['CK',2,'001','POLO','Plan/Day',3,46375,1,2]],{origin:'A1'});title.H2.z=title.I2.z='dd-mmm-yyyy';await c.parseRawPlanFile(file({Plan:title}));
 const bad=sheet();bad.F2={t:'n',f:'SUM(H2:I2)'};await assert.rejects(()=>c.parseRawPlanFile(file({Plan:bad})),/no saved formula result/);
 bad.F2={t:'n',f:'SUM(H2:I2)',v:3};parsed=await c.parseRawPlanFile(file({Plan:bad}));assert.equal(parsed.rows[0].Total,'3');
 bad.H2={t:'e',v:7};await assert.rejects(()=>c.parseRawPlanFile(file({Plan:bad})),/Excel cell H2/);
 const mac=sheet();parsed=await c.parseRawPlanFile(file({Plan:mac},{date1904:true}));assert.equal(parsed.rows[0].PSD,'2030-12-20');
 await assert.rejects(()=>c.parseRawPlanFile({name:'plan.xls',text:async()=>''}),/CSV or .xlsx/);
 if(process.argv[2]){const bytes=fs.readFileSync(process.argv[2]);parsed=await c.parseRawPlanFile({name:'Plan_19th Dec.csv.xlsx',arrayBuffer:async()=>bytes});assert.equal(parsed.rows.length,4259);assert.equal(parsed.dateFields.length,18);assert.equal(parsed.rows[0].Total,'12749');assert.equal(parsed.rows[0]['Line #'],'1');assert.equal(parsed.rows[0].PCD,'2026-12-14');for(const row of parsed.rows){for(const field of ['PCD','PSD','PFD','Delivery'])if(row[field])assert.ok(c.planningCsvDate(row[field]));if(row.Buyer&&row['Line #']&&['Plan/Day','SAH/Day','Clock Hour/Day'].includes(row.Criteria))assert.equal(Number(row.Total),parsed.dateFields.reduce((s,d)=>s+Number(row[d]||0),0));}console.log('PASS actual private workbook: 4,259 rows, 18 dates, cached formulas and source totals reconciled');}
 console.log('PASS Excel/CSV automatic headers, reordered columns, multiple sheets/titles, date systems, identifiers, formula caches and errors');
})().catch(e=>{console.error(e);process.exitCode=1});
