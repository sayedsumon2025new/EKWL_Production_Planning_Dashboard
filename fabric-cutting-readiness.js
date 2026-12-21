/* Lossless source viewer; no forecast or source-value recalculation. */
const FCR_HEADERS=["EWO", "Buyer", "Style", "Gmt. Color", "Order Qty", "Booking KG", "RFD Receive KG", "Consumption", "Cuttable from Receive PCS", "Total Cutting PCS", "Ready to Cut PCS", "Latest Cut Date", "Latest Cut Qty PCS", "Status", "Estimated Fabric Used KG", "Estimated Receive Balance KG", "Order Cutting Balance PCS", "Cutting Achievement %", "Cutting Color", "Cutting Order Qty", "Order Qty Difference PCS", "Cutting Snapshot Date", "Report Date Cut PCS", "Cutting Data Status", "Color Match", "Report Date", "Wash Planned Allocation KG"];
const FCR_PAGE_SIZE=50;
let FCR_ROWS=[],FCR_FILTERED=[],FCR_DATA=null,FCR_PAGE=1,FCR_TAB='analysis',FCR_LOADING=null,FCR_TOKEN=0,FCR_FILE_TOKEN=0,FCR_PREVIEW=null,FCR_UPLOADING=false,FCR_AT=0,FCR_OWNER='';
const fcrEl=id=>document.getElementById(id);
const fcrText=(id,text)=>{const el=fcrEl(id);if(el)el.textContent=text;};
const fcrEscape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function parseFabricReadinessCSV(text){
 const records=parseEmbellishmentRecords(text),headers=records.shift();
 if(!headers||JSON.stringify(headers)!==JSON.stringify(FCR_HEADERS))throw Error('CSV must contain the exact 27 Fabric & Cutting Readiness headings in their original order.');
 // Ignore only empty physical lines; a full row of 27 blank cells is retained.
 const rows=records.filter(r=>!(r.length===1&&r[0]===''));
 if(!rows.length||rows.length>100000)throw Error('CSV must contain 1–100,000 data rows.');
 const encoder=new TextEncoder();
 rows.forEach((row,i)=>{if(row.length!==27||row.some(v=>encoder.encode(v).length>65535))throw Error('CSV row '+(i+2)+': expected 27 text cells, each at most 65,535 UTF-8 bytes.');});
 return rows;
}
function verifyFabricReadiness(data){
 if(!data||JSON.stringify(data.headers)!==JSON.stringify(FCR_HEADERS)||!Array.isArray(data.rows)||data.integrity?.complete!==true||data.integrity.row_count!==data.rows.length)throw Error('Readiness source verification failed.');
 if(data.rows.some(row=>!Array.isArray(row)||row.length!==27||row.some(v=>typeof v!=='string')))throw Error('Readiness source cell types changed.');
 if(data.report){if(Number(data.report.expected_rows)!==data.rows.length||Number(data.report.received_rows)!==data.rows.length||data.integrity.batch_id!==data.report.id)throw Error('Readiness batch counts do not match.');}
 else if(data.rows.length)throw Error('Readiness rows have no verified source file.');
 return data;
}
function selectFabricReadinessTab(tab){
 if(typeof canAccessSlide==='function'&&!canAccessSlide(11))return;
 FCR_TAB=tab==='readiness'?'readiness':'analysis';
 for(const name of ['analysis','readiness']){const button=fcrEl('fcr-tab-'+name),panel=fcrEl('fcr-panel-'+name);button?.setAttribute('aria-selected',String(FCR_TAB===name));if(panel)panel.hidden=FCR_TAB!==name;}
 if(FCR_TAB==='readiness')loadFabricReadiness();
}
function loadFabricReadiness(force=false){
 if(!SITE_AUTH_USER?.id||!canAccessSlide(11))return Promise.resolve();
 const owner=SITE_SESSION_GENERATION+'|'+SITE_AUTH_USER.id;
 if(!force&&FCR_OWNER===owner&&FCR_DATA&&Date.now()-FCR_AT<60000)return Promise.resolve(FCR_DATA);
 if(!force&&FCR_OWNER===owner&&FCR_LOADING)return FCR_LOADING;
 const token=++FCR_TOKEN;FCR_OWNER=owner;if(force){FCR_DATA=null;FCR_AT=0;}
 const current=()=>token===FCR_TOKEN&&owner===SITE_SESSION_GENERATION+'|'+SITE_AUTH_USER?.id&&canAccessSlide(11);
 fcrText('fcr-message','Loading saved readiness report…');fcrEl('fcr-export').disabled=true;
 const task=(async()=>{try{
  const {data,error}=await SB.request('fabric-cutting-readiness',{action:'read'});if(error)throw error;if(!current())return;
  FCR_DATA=verifyFabricReadiness(data);FCR_ROWS=data.rows;FCR_AT=Date.now();FCR_PAGE=1;fcrFilter();
  fcrText('fcr-source',data.report?data.report.file_name+' · Saved '+data.report.completed_at+' UTC · '+FCR_ROWS.length.toLocaleString()+' source rows':'No saved file yet. Admin can upload Fabric & Cutting Readiness.csv from Upload / Data Control.');
  fcrText('fcr-message',data.report?'All 27 source columns verified. Blank cells show —; source values and review statuses are preserved.':'No Fabric & Cutting Readiness report uploaded.');
  return data;
 }catch(e){if(current()){FCR_DATA=null;FCR_ROWS=[];FCR_AT=0;fcrFilter();fcrText('fcr-source','');fcrText('fcr-message',e?.message||String(e));}}finally{if(current())FCR_LOADING=null;}})();FCR_LOADING=task;return task;
}
function fcrFilter(changed=''){
 const selects=[['buyer',1],['color',3],['status',13],['cutting-status',23],['match',24],['date',25]];
 for(const [name,col] of selects){const el=fcrEl('fcr-'+name);if(!el)continue;const prior=el.value,values=[...new Set(FCR_ROWS.map(r=>r[col]).filter(Boolean))].sort((a,b)=>a.localeCompare(b));el.replaceChildren(new Option({buyer:'All buyers',color:'All colors',status:'All statuses','cutting-status':'All cutting statuses',match:'All color matches',date:'All report dates'}[name],''),...values.map(v=>new Option(v,v)));el.value=values.includes(prior)?prior:'';}
 const search=(fcrEl('fcr-search')?.value||'').toLocaleLowerCase();
 FCR_FILTERED=[];FCR_ROWS.forEach((row,i)=>{if(selects.every(([n,c])=>!fcrEl('fcr-'+n)?.value||row[c]===fcrEl('fcr-'+n).value)&&(!search||row.some(v=>v.toLocaleLowerCase().includes(search))))FCR_FILTERED.push(i);});
 FCR_PAGE=1;renderFabricReadiness();
}
function clearFabricReadinessFilters(){for(const id of ['search','buyer','color','status','cutting-status','match','date'])if(fcrEl('fcr-'+id))fcrEl('fcr-'+id).value='';fcrFilter();}
function renderFabricReadiness(){
 const pages=Math.max(1,Math.ceil(FCR_FILTERED.length/FCR_PAGE_SIZE));FCR_PAGE=Math.max(1,Math.min(FCR_PAGE,pages));
 const table=fcrEl('fcr-table');if(!table)return;
 const indices=FCR_FILTERED.slice((FCR_PAGE-1)*FCR_PAGE_SIZE,FCR_PAGE*FCR_PAGE_SIZE);
 table.innerHTML='<thead><tr>'+FCR_HEADERS.map(h=>'<th scope="col">'+fcrEscape(h)+'</th>').join('')+'</tr></thead><tbody>'+indices.map(i=>'<tr data-fcr-source-row="'+(i+2)+'">'+FCR_ROWS[i].map(v=>'<td title="'+fcrEscape(v)+'">'+(v===''?'<span class="fcr-empty">—</span>':fcrEscape(v))+'</td>').join('')+'</tr>').join('')+'</tbody>';
 fcrText('fcr-count',FCR_FILTERED.length.toLocaleString()+' / '+FCR_ROWS.length.toLocaleString()+' source rows · 27 columns');
 fcrText('fcr-page','Page '+FCR_PAGE+' / '+pages);
 for(const [id,disabled] of [['first',FCR_PAGE===1],['prev',FCR_PAGE===1],['next',FCR_PAGE===pages],['last',FCR_PAGE===pages]])if(fcrEl('fcr-'+id))fcrEl('fcr-'+id).disabled=disabled;
 if(fcrEl('fcr-export'))fcrEl('fcr-export').disabled=!FCR_DATA||!SITE_AUTH_USER?.id||!canAccessSlide(11)||!FCR_FILTERED.length;
}
function fabricReadinessPage(value){const pages=Math.max(1,Math.ceil(FCR_FILTERED.length/FCR_PAGE_SIZE));FCR_PAGE=value==='first'?1:value==='last'?pages:FCR_PAGE+value;renderFabricReadiness();}
function fabricReadinessCSV(){return '\uFEFF'+[FCR_HEADERS,...FCR_FILTERED.map(i=>FCR_ROWS[i])].map(row=>row.map(v=>'"'+v.replace(/"/g,'""')+'"').join(',')).join('\r\n');}
function exportFabricReadiness(){
 if(!FCR_DATA||!SITE_AUTH_USER?.id||!canAccessSlide(11)||FCR_OWNER!==SITE_SESSION_GENERATION+'|'+SITE_AUTH_USER.id||!FCR_FILTERED.length)return;
 const url=URL.createObjectURL(new Blob([fabricReadinessCSV()],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='Fabric & Cutting Readiness-filtered.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function previewFabricReadiness(){
 const token=++FCR_FILE_TOKEN,owner=SITE_AUTH_USER?.id,file=fcrEl('fcr-file')?.files?.[0];FCR_PREVIEW=null;
 fcrText('fcr-upload-message','Reading CSV…');
 try{if(!siteIsAdmin())throw Error('Admin access required.');if(!file||!file.name.toLowerCase().endsWith('.csv'))throw Error('Select Fabric & Cutting Readiness.csv.');if(file.size>20*1024*1024)throw Error('CSV must be at most 20 MiB.');
  const bytes=await file.arrayBuffer(),rows=parseFabricReadinessCSV(new TextDecoder('utf-8',{fatal:true}).decode(bytes));const digest=await crypto.subtle.digest('SHA-256',bytes),hash=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
  if(token!==FCR_FILE_TOKEN||owner!==SITE_AUTH_USER?.id||!siteIsAdmin())return;
  FCR_PREVIEW={file,rows,hash};fcrText('fcr-upload-message',file.name+' · '+rows.length.toLocaleString()+' rows · all 27 headings verified. Ready to upload.');
 }catch(e){if(token===FCR_FILE_TOKEN)fcrText('fcr-upload-message',e.message||String(e));}
}
async function uploadFabricReadiness(){
 if(FCR_UPLOADING)return;const preview=FCR_PREVIEW,owner=SITE_AUTH_USER?.id,generation=SITE_SESSION_GENERATION;
 const current=()=>owner===SITE_AUTH_USER?.id&&generation===SITE_SESSION_GENERATION&&siteIsAdmin();
 let id=null,finalizing=false;
 try{if(!current()||!preview||preview.file!==fcrEl('fcr-file')?.files?.[0])throw Error('Select and preview the CSV first.');FCR_UPLOADING=true;fcrEl('fcr-upload-button').disabled=true;fcrEl('fcr-file').disabled=true;
  const request=async payload=>{if(!current())throw Error('Account changed.');const {data,error}=await SB.request('fabric-cutting-readiness',payload);if(error)throw error;if(!current())throw Error('Account changed.');return data;};
  id=(await request({action:'begin',file_name:preview.file.name,headers:FCR_HEADERS,expected_rows:preview.rows.length,file_sha256:preview.hash})).id;
  for(let i=0;i<preview.rows.length;i+=100){const result=await request({action:'chunk',id,start_row:i+2,rows:preview.rows.slice(i,i+100)});if(result.received_rows!==Math.min(i+100,preview.rows.length))throw Error('Uploaded source count did not match.');fcrText('fcr-upload-message','Uploaded '+result.received_rows+' / '+preview.rows.length+' rows…');}
  finalizing=true;await request({action:'finalize',id});++FCR_TOKEN;FCR_LOADING=null;FCR_DATA=null;FCR_AT=0;await loadFabricReadiness(true);
  if(!current())return;if(FCR_DATA?.report?.id!==id||FCR_ROWS.length!==preview.rows.length||FCR_ROWS.some((r,i)=>r.some((v,j)=>v!==preview.rows[i][j])))throw Error('Saved source read-back could not be verified. Reload SQL before retrying.');
  fcrText('fcr-upload-message','Saved and verified '+FCR_ROWS.length.toLocaleString()+' rows with all 27 source columns.');FCR_PREVIEW=null;
  if(typeof refreshDashboardAfterSuccessfulUpload==='function')await refreshDashboardAfterSuccessfulUpload('fabricreadiness');
 }catch(e){if(current()){if(id&&!finalizing)await SB.request('fabric-cutting-readiness',{action:'abort',id}).catch(()=>{});fcrText('fcr-upload-message',e.message||String(e));}}finally{if(current()){FCR_UPLOADING=false;fcrEl('fcr-upload-button').disabled=false;fcrEl('fcr-file').disabled=false;}}
}
function resetFabricReadiness(){++FCR_TOKEN;++FCR_FILE_TOKEN;FCR_ROWS=[];FCR_FILTERED=[];FCR_DATA=null;FCR_LOADING=null;FCR_PREVIEW=null;FCR_AT=0;FCR_OWNER='';FCR_UPLOADING=false;FCR_TAB='analysis';
 for(const id of ['search','buyer','color','status','cutting-status','match','date','file'])if(fcrEl('fcr-'+id))fcrEl('fcr-'+id).value='';
 if(fcrEl('fcr-file'))fcrEl('fcr-file').disabled=false;if(fcrEl('fcr-upload-button'))fcrEl('fcr-upload-button').disabled=false;
 for(const name of ['analysis','readiness']){fcrEl('fcr-tab-'+name)?.setAttribute('aria-selected',String(name==='analysis'));if(fcrEl('fcr-panel-'+name))fcrEl('fcr-panel-'+name).hidden=name!=='analysis';}
 renderFabricReadiness();fcrText('fcr-source','');fcrText('fcr-message','Open this tab to load its saved CSV.');fcrText('fcr-upload-message','Select the original 27-column CSV.');
}
document.addEventListener('DOMContentLoaded',()=>{fcrEl('fcr-search')?.addEventListener('input',()=>fcrFilter());renderFabricReadiness();});
