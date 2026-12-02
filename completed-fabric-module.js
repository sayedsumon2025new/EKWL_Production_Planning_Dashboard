/* Slide 22: exact source cells, isolated staging, verified active snapshots. */
const CF_HEADERS=Object.freeze(['EWO','Color','Order Qty (PCS)','Body Booking KG','Body Receive KG','Balance KG','Receive %','Status','Matching Type','EWO Status']);
const CF_PAGE_SIZE=50;
const CF_NUMERIC_HEADERS=Object.freeze(['Order Qty (PCS)','Body Booking KG','Body Receive KG','Balance KG','Receive %']);
let CF_ROWS=[],CF_PAGE=1,CF_MODE='sql',CF_PREVIEW=null,CF_LOAD_TOKEN=0,CF_FILE_TOKEN=0;
let CF_FILE_NAME='',CF_UPLOADED_AT='';
function cfMessage(id,text){const el=document.getElementById(id);if(el)el.textContent=text;}
function parseCompletedFabricCSV(text){
  const records=parseRecords(text,true,true),headers=records.shift();
  if(!headers||headers.length!==CF_HEADERS.length||headers.some((h,i)=>h!==CF_HEADERS[i]))
    throw Error('CSV must contain the same 10 columns in the supplied order.');
  if(!records.length||records.length>100000)throw Error('Provide 1–100,000 data rows.');
  return records.map((cells,i)=>{
    if(cells.length!==CF_HEADERS.length)throw Error(`CSV row ${i+2}: expected 10 cells; found ${cells.length}.`);
    if(!cells.some(v=>v.trim()))throw Error(`CSV row ${i+2} is empty.`);
    return {source_row_no:i+2,...Object.fromEntries(CF_HEADERS.map((h,j)=>[h,cells[j]]))};
  });
}
// Format only the report display; uploaded SQL cell text stays exact.
function completedFabricDisplayValue(header,value){
  const text=String(value??'');
  if(!CF_NUMERIC_HEADERS.includes(header)||!text.trim())return text;
  const numeric=header==='Receive %'?text.trim().replace(/%$/, '').trim():text.trim();
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(numeric))return text;
  const number=Number(numeric);if(!Number.isFinite(number))return text;
  const formatted=number.toLocaleString('en-US',{maximumFractionDigits:0});
  return (formatted==='-0'?'0':formatted)+(header==='Receive %'?'%':'');
}
function completedFabricSetRows(rows,fileName,uploadedAt='',mode='sql'){
  CF_ROWS=rows;CF_FILE_NAME=fileName;CF_UPLOADED_AT=uploadedAt;CF_MODE=mode;CF_PAGE=1;
  for(const [id,key,label] of [['cf-status','Status','All statuses'],['cf-match','Matching Type','All matching types'],['cf-ewo-status','EWO Status','All EWO statuses']]){
    const el=document.getElementById(id);if(!el)continue;
    const previous=el.value,values=[...new Set(rows.map(r=>String(r[key]??'')).filter(Boolean))].sort();
    el.innerHTML=`<option value="">${label}</option>`+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');
    el.value=values.includes(previous)?previous:'';
  }
  renderCompletedFabricModule();
}
function completedFabricFilteredRows(){
  const value=id=>document.getElementById(id)?.value||'',q=value('cf-search').trim().toLowerCase();
  return CF_ROWS.filter(r=>(!q||['EWO','Color'].some(h=>String(r[h]??'').toLowerCase().includes(q)))&&
    [['cf-status','Status'],['cf-match','Matching Type'],['cf-ewo-status','EWO Status']].every(([id,key])=>!value(id)||r[key]===value(id)));
}
function renderCompletedFabricModule(){
  const table=document.getElementById('cf-table');if(!table)return;
  const rows=completedFabricFilteredRows(),pages=Math.max(1,Math.ceil(rows.length/CF_PAGE_SIZE));
  CF_PAGE=Math.max(1,Math.min(CF_PAGE,pages));const start=(CF_PAGE-1)*CF_PAGE_SIZE;
  const kpis=document.getElementById('cf-kpis');
  if(kpis)kpis.innerHTML=[['SOURCE ROWS',rows.length],['DISTINCT EWO',new Set(rows.map(r=>r.EWO).filter(Boolean)).size],['SHORT',rows.filter(r=>r.Status==='Short').length],['NEED REVIEW',rows.filter(r=>r.Status==='Need Review').length]].map(([label,n])=>
    `<div class="kpi"><div class="kpi-lbl">${label}</div><div class="kpi-val">${n.toLocaleString('en-US')}</div><div class="kpi-sub">Current filters</div></div>`).join('');
  table.innerHTML='<table class="dt"><thead><tr><th>CSV row</th>'+CF_HEADERS.map(h=>`<th class="${CF_NUMERIC_HEADERS.includes(h)?'num':''}">${esc(h)}</th>`).join('')+'</tr></thead><tbody>'+rows.slice(start,start+CF_PAGE_SIZE).map(r=>
    `<tr><td>${r.source_row_no}</td>`+CF_HEADERS.map(h=>`<td class="${CF_NUMERIC_HEADERS.includes(h)?'num':''}">${esc(completedFabricDisplayValue(h,r[h]))}</td>`).join('')+'</tr>').join('')+(rows.length?'':'<tr><td colspan="11">No matching rows.</td></tr>')+'</tbody></table>';
  const pager=document.getElementById('cf-pagination');if(pager)pager.innerHTML=`<span>${rows.length?start+1:0}–${Math.min(start+CF_PAGE_SIZE,rows.length)} of ${rows.length} rows</span>
    <button class="pg-btn" ${CF_PAGE<=1?'disabled':''} onclick="completedFabricPage(${CF_PAGE-1})">← Previous</button><span>Page ${CF_PAGE} / ${pages}</span>
    <button class="pg-btn" ${CF_PAGE>=pages?'disabled':''} onclick="completedFabricPage(${CF_PAGE+1})">Next →</button>`;
  cfMessage('cf-msg',`${CF_MODE==='preview'?'LOCAL CSV PREVIEW':'SAVED DATA'} · ${rows.length} / ${CF_ROWS.length} rows`);
  cfMessage('cf-source',`${CF_FILE_NAME||'No uploaded file'}${CF_UPLOADED_AT?' · Uploaded '+new Date(CF_UPLOADED_AT).toLocaleString():''} · All 10 source columns · Whole numbers · Blank cells remain blank.`);
}
function completedFabricFiltersChanged(){CF_PAGE=1;renderCompletedFabricModule();}
function completedFabricPage(page){CF_PAGE=page;renderCompletedFabricModule();}
function clearCompletedFabricFilters(){for(const id of ['cf-search','cf-status','cf-match','cf-ewo-status']){const el=document.getElementById(id);if(el)el.value='';}completedFabricFiltersChanged();}
async function previewCompletedFabricFile(){
  const file=document.getElementById('cf-file')?.files?.[0],token=++CF_FILE_TOKEN;
  CF_PREVIEW=null;
  if(!file){cfMessage('cf-upload-msg','Select Completed Fabric Database.csv.');return;}
  try{
    const rows=parseCompletedFabricCSV(await file.text());if(token!==CF_FILE_TOKEN)return;
    ++CF_LOAD_TOKEN;CF_PREVIEW={file,rows};completedFabricSetRows(rows,file.name,'','preview');
    cfMessage('cf-upload-msg',`✓ Local preview: ${rows.length} rows, 10 columns. Open Slide 22 to inspect, then upload to save.`);
  }catch(e){if(token===CF_FILE_TOKEN)cfMessage('cf-upload-msg','CSV preview failed: '+(e?.message||e));}
}
async function loadCompletedFabricModule(force=false){
  if(!SITE_AUTH_USER?.id||!canAccessSlide(22))return;
  if(CF_MODE==='preview'&&!force){renderCompletedFabricModule();return;}
  const token=++CF_LOAD_TOKEN,session=SITE_SESSION_GENERATION,userId=SITE_AUTH_USER.id;
  const current=()=>token===CF_LOAD_TOKEN&&session===SITE_SESSION_GENERATION&&userId===SITE_AUTH_USER?.id;
  cfMessage('cf-msg','Loading saved data…');
  try{
    const rows=await loadActiveModuleRows('completedfabric',force);if(!current())return;
    completedFabricSetRows(rows,rows[0]?.file_name||'',rows[0]?.uploaded_at||'');
    if(!rows.length)cfMessage('cf-msg','No uploaded snapshot yet');
  }catch(e){if(current())cfMessage('cf-msg','Could not reload saved data: '+(e?.message||e));}
}
async function uploadCompletedFabricFile(){
  if(!siteIsAdmin()){cfMessage('cf-upload-msg','Admin access required.');return;}
  const file=document.getElementById('cf-file')?.files?.[0],button=document.getElementById('cf-upload-btn');
  if(!file){cfMessage('cf-upload-msg','Select Completed Fabric Database.csv first.');return;}
  if(button.disabled)return;button.disabled=true;
  const session=SITE_SESSION_GENERATION,userId=SITE_AUTH_USER?.id;
  const current=()=>session===SITE_SESSION_GENERATION&&userId===SITE_AUTH_USER?.id;
  let activated=false;
  try{
    const rows=CF_PREVIEW?.file===file?CF_PREVIEW.rows:parseCompletedFabricCSV(await file.text());
    if(!current())return;
    const {error:setupError}=await SB.rpc('prepare_completed_fabric_upload',{});
    if(setupError)throw setupError;
    if(!current())return;
    const batchId=crypto.randomUUID();
    for(let offset=0;offset<rows.length;offset+=150){
      if(!current())return;
      const part=rows.slice(offset,offset+150).map(row=>({...row,batch_id:batchId,file_name:file.name}));
      const {error}=await SB.from('completed_fabric_rows').insert(part);if(error)throw error;
      if(!current())return;
      cfMessage('cf-upload-msg',`Uploading ${Math.min(offset+part.length,rows.length)} / ${rows.length} rows…`);
    }
    if(!current())return;
    const {data,error}=await SB.rpc('finalize_completed_fabric_upload',{p_batch_id:batchId,p_expected_rows:rows.length,p_file_name:file.name});
    if(error)throw error;
    if(data?.status!=='SUCCESS'||Number(data.uploaded_rows)!==rows.length)throw Error('SQL row-count verification failed.');
    activated=true;if(!current())return;
    CF_MODE='sql';CF_PREVIEW=null;
    await refreshDashboardAfterSuccessfulUpload('completedfabric');
    if(!current())return;
    await loadCompletedFabricModule();
    if(current())cfMessage('cf-upload-msg',`✓ ${rows.length} rows verified and saved. Open Slide 22.`);
  }catch(e){if(current())cfMessage('cf-upload-msg',(activated?'Saved; refresh failed: ':'Upload not activated: ')+(e?.message||e));}
  finally{button.disabled=false;}
}
function resetCompletedFabricModule(){
  ++CF_LOAD_TOKEN;++CF_FILE_TOKEN;CF_ROWS=[];CF_PREVIEW=null;CF_PAGE=1;CF_MODE='sql';CF_FILE_NAME='';CF_UPLOADED_AT='';
  for(const id of ['cf-file','cf-search']){const el=document.getElementById(id);if(el)el.value='';}
  completedFabricSetRows([],'');cfMessage('cf-msg','Waiting for sign in…');cfMessage('cf-upload-msg','Select Completed Fabric Database.csv.');
}
