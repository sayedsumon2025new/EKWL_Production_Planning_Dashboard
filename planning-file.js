/* Stable planning template recognition; original workbook stays unchanged. */
function planningHeaderKey(value){return String(value??'').replace(/^\uFEFF/,'').trim().toLowerCase().replace(/[^a-z0-9]/g,'');}
function planningCanonicalHeader(value){
 const text=String(value??'').replace(/^\uFEFF/,'').trim();
 const groups={Unit:['unit'], 'Line #':['line','line#','line no','line number'],Buyer:['buyer','buyer name'], 'Product Type':['product type','item','item name','item type'],Product:['product','product name'],EWO:['ewo','ewo no','ewo number'],Stroke:['stroke'], 'P.O.':['p.o.','po no','po number'],Col:['col','color','colour'],Print:['print'],Emb:['emb','embroidery'],Outsource:['outsource'], 'Order qty':['order qty','order quantity','order qty pcs'], 'Planned qty':['planned qty','planned quantity','plan qty'],PCD:['pcd'],PSD:['psd'],PFD:['pfd'],Delivery:['delivery','delivery date'],'Strip Plan Qty':['strip plan qty'],Manpower:['manpower'],SMV:['smv'],Average:['average'],Criteria:['criteria'],Total:['total']};
 const key=planningHeaderKey(text);for(const [canonical,aliases] of Object.entries(groups))if(aliases.some(alias=>planningHeaderKey(alias)===key))return canonical;
 return text;
}
function planningHeaderRow(rows){return rows.slice(0,30).findIndex(row=>{const fields=new Set(row.map(planningCanonicalHeader));return ['Buyer','Line #','EWO','Criteria','Total'].every(x=>fields.has(x));});}
function planningNormalizeGrid(records){
 records=records.filter(row=>row.some(value=>String(value??'').trim()!==''));if(records.length<2)throw Error('Planning file is empty.');
 const start=planningHeaderRow(records);if(start>0)records=records.slice(start);
 const fields=records[0].map(planningCanonicalHeader),seen=new Set();for(const field of fields){if(!field)throw Error('A planning column header is blank.');if(seen.has(field))throw Error('Duplicate CSV header: '+field+' (after automatic mapping).');seen.add(field);}
 return [fields,...records.slice(1)];
}
function planningExcelDate(serial,date1904=false){
 const d=XLSX.SSF.parse_date_code(Number(serial),{date1904});if(!d)throw Error('Invalid Excel date.');
 const iso=String(d.y).padStart(4,'0')+'-'+String(d.m).padStart(2,'0')+'-'+String(d.d).padStart(2,'0');if(!validDate(iso))throw Error('Invalid Excel date.');return iso;
}
function planningExcelValue(cell,header,date1904,address){
 if(!cell)return '';
 if(cell.t==='e'||cell.f&&(cell.v===undefined||cell.v===null))throw Error('Excel cell '+address+' has an error or no saved formula result. Recalculate and save the workbook in Excel, then upload again.');
 if(cell.v===undefined||cell.v===null)return '';
 if(cell.t==='n'&&(['PCD','PSD','PFD','Delivery'].includes(header)||header===null&&XLSX.SSF.is_date(cell.z||'')))return planningExcelDate(cell.v,date1904);
 if(cell.t==='n'&&['EWO','P.O.','Line #'].includes(header)&&/^0{2,}$/.test(cell.z||''))return String(cell.v).padStart(cell.z.length,'0');
 return String(cell.v).trim();
}
async function planningFileRecords(file,options={}){
 if(file.size>20*1024*1024)throw Error('Planning file exceeds 20 MB.');
 if(!/\.xlsx$/i.test(file.name||'')){
  if(file.name&&!/\.csv$/i.test(file.name))throw Error('Choose a CSV or .xlsx Excel workbook.');
  return planningNormalizeGrid(parseRecords(await file.text()));
 }
 if(typeof XLSX==='undefined')throw Error('Excel support is unavailable. Reload the page.');
 const workbook=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false,cellNF:true,cellFormula:true,sheetStubs:true});
 const date1904=!!workbook.Workbook?.WBProps?.date1904,candidates=[];
 for(const name of workbook.SheetNames){
  const sheet=workbook.Sheets[name];if(!sheet?.['!ref'])continue;const range=XLSX.utils.decode_range(sheet['!ref']);if(range.e.c>499||range.e.r>100000)continue;
  const headers=[];for(let r=range.s.r;r<=Math.min(range.e.r,range.s.r+29);r++){const row=[];for(let c=range.s.c;c<=range.e.c;c++){const address=XLSX.utils.encode_cell({r,c});try{row.push(planningExcelValue(sheet[address],null,date1904,address));}catch(_){row.push('');}}headers.push(row);}
  const row=planningHeaderRow(headers);if(row>=0)candidates.push({name,sheet,range,start:range.s.r+row,fields:headers[row].map(planningCanonicalHeader)});
 }
 const preferred=String(options.sheetName||'Plan').trim().toLowerCase();
 const named=candidates.filter(x=>x.name.trim().toLowerCase()===preferred),choices=named.length===1?named:candidates;
 if(choices.length!==1)throw Error(choices.length?'Several planning sheets were found. Save the intended Plan sheet name in Permanent Buyer / Item name mapping; keep all workbook tabs.':'No planning sheet found. Required headers: Buyer, Line #, EWO, Criteria, Total and daily dates.');
 const {sheet,range,start,fields}=choices[0];
 for(let j=0;j<fields.length;j++){const address=XLSX.utils.encode_cell({r:start,c:range.s.c+j});fields[j]=planningCanonicalHeader(planningExcelValue(sheet[address],null,date1904,address));}
 // Ignore fully blank formatted trailing columns, never discard a named column.
 let width=fields.length;while(width&&!fields[width-1]){const c=range.s.c+width-1;for(let r=start+1;r<=range.e.r;r++){const cell=sheet[XLSX.utils.encode_cell({r,c})];if(cell?.v!==undefined&&String(cell.v).trim()!=='')throw Error('Data under a blank Excel header. Add its column name.');}width--;}
 const records=[fields.slice(0,width)];for(let r=start+1;r<=range.e.r;r++){const row=[];for(let j=0;j<width;j++){const address=XLSX.utils.encode_cell({r,c:range.s.c+j});row.push(planningExcelValue(sheet[address],fields[j],date1904,address));}records.push(row);}
 return planningNormalizeGrid(records);
}
