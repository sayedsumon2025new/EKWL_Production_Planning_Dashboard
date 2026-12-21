/* Shared report lifecycle only. Queries and source-row transformations are unchanged. */
const SHARED_REPORT_LOADS=new Map();
const SHARED_REPORT_VIEWS=new Map();
const SHARED_REPORT_FALLBACKS=new Map();
let HOME_FIRST_DATA_TIMING=null;

// Opt in with ?ekwlPerf=1 or window.EKWL_PERF_ENABLED=true before loading.
// No report data, credentials, or user identifiers are recorded.
function startDashboardTiming(name){
  if(typeof window==='undefined'||typeof performance==='undefined')return ()=>{};
  const enabled=window.EKWL_PERF_ENABLED===true||new URLSearchParams(window.location.search).get('ekwlPerf')==='1';
  if(!enabled||typeof performance.mark!=='function'||typeof performance.measure!=='function')return ()=>{};
  const id=(startDashboardTiming.sequence=(startDashboardTiming.sequence||0)+1);
  const start='ekwl:'+name+':'+id+':start',end='ekwl:'+name+':'+id+':end';
  performance.mark(start);let finished=false;
  return (details={})=>{
    if(finished)return;finished=true;
    performance.mark(end);
    const measurement=performance.measure('ekwl:'+name,start,end);
    (window.EKWL_TIMINGS||(window.EKWL_TIMINGS=[])).push({name,durationMs:measurement.duration,...details});
    performance.clearMarks(start);performance.clearMarks(end);
  };
}

function finishHomeFirstDataTiming(){
  if(HOME_FIRST_DATA_TIMING){HOME_FIRST_DATA_TIMING({status:'rendered'});HOME_FIRST_DATA_TIMING=null;}
}

function sharedReportsForSlide(n){
  // Slide 21's invoker view/RPC read their evidence in SQL, not from these arrays.
  // No standalone Sewing/Production slide exists in the current slide registry.
  return Number(n)===7?['sewing','production','gantt-cutting','embellishment']:Number(n)===11?['fabric','sewing']:[];
}

function sharedReportsReady(names){
  return names.every(name=>{
    const entry=SHARED_REPORT_LOADS.get(name);
    return entry?.loaded&&Date.now()-entry.at<60000&&entry.generation===SITE_SESSION_GENERATION&&entry.userId===SITE_AUTH_USER?.id;
  });
}

// Called only after the existing persistent-cache owner checks succeed.
// Legacy v3 snapshots predate the flags and were written after all reports completed.
function registerSharedReportCache(availability,rows){
  for(const name of ['fabric','sewing','production']){
    if(Array.isArray(rows[name])&&(availability===undefined||availability[name]===true)){
      SHARED_REPORT_FALLBACKS.set(name,{rows:rows[name],generation:SITE_SESSION_GENERATION,userId:SITE_AUTH_USER?.id});
    }
  }
}

function sharedReportCacheAvailability(){
  return Object.fromEntries(['fabric','sewing','production'].map(name=>{
    const fallback=SHARED_REPORT_FALLBACKS.get(name);
    return [name,sharedReportsReady([name])||!!(fallback&&fallback.generation===SITE_SESSION_GENERATION&&fallback.userId===SITE_AUTH_USER?.id)];
  }));
}

function invalidateSharedReports(names=['fabric','sewing','production','gantt-cutting','embellishment']){
  for(const name of names){SHARED_REPORT_LOADS.delete(name);SHARED_REPORT_FALLBACKS.delete(name);}
  SHARED_REPORT_VIEWS.clear();
  if(typeof GANTT_STOCK_CACHE!=='undefined')GANTT_STOCK_CACHE=null;
  if(names.includes('gantt-cutting')&&typeof GANTT_RFD_CUTTING!=='undefined')GANTT_RFD_CUTTING=null;
  if(names.includes('embellishment')&&typeof GANTT_EMBELLISHMENT!=='undefined')GANTT_EMBELLISHMENT=[];
}

function loadSharedReport(name){
  const generation=SITE_SESSION_GENERATION,userId=SITE_AUTH_USER?.id;
  if(!userId)return Promise.reject(Error('Sign in before loading reports.'));
  const existing=SHARED_REPORT_LOADS.get(name);
  if(existing?.generation===generation&&existing.userId===userId&&(!existing.loaded||Date.now()-existing.at<60000))return existing.promise;
  const entry={generation,userId,loaded:false,promise:null};
  SHARED_REPORT_LOADS.set(name,entry);
  const current=()=>generation===SITE_SESSION_GENERATION&&userId===SITE_AUTH_USER?.id&&SHARED_REPORT_LOADS.get(name)===entry;
  const label={fabric:'Fabrics & Cutting',sewing:'Sewing I/O',production:'Date Wise Production','gantt-cutting':'Fabric & Cutting Readiness',embellishment:'Embellishment'}[name];
  const finish=startDashboardTiming('report.'+name);let requests=0;
  setLoadChip('load-'+name,'loading',label);
  entry.promise=(async()=>{
    try{
      const paged=async build=>{
        if(typeof SB.reportSnapshot==='function'){
          requests++;const {data,error}=await SB.reportSnapshot(name);
          if(error)throw error;
          if(data?.format!=='report-rows-v1'||data.kind!==name||!Array.isArray(data.rows)
              ||data.integrity?.complete!==true||data.integrity.row_count!==data.rows.length)
            throw Error('Report snapshot integrity check failed.');
          return data.rows;
        }
        return sbPaged(()=>{requests++;return build();});
      };
      let rows;
      if(name==='gantt-cutting'){
        if(current()){GANTT_RFD_CUTTING=null;GANTT_STOCK_CACHE=null;}
        requests++;const {data,error}=await (typeof SB.reportSnapshot==='function'?SB.reportSnapshot('readiness-stock'):SB.request('reports/snapshot',{kind:'readiness-stock'}));
        if(error)throw error;rows=verifyReadinessStock(data);
      }else if(name==='embellishment'){
        rows=await paged(()=>SB.from('embellishment_send_receive_rows').select('*').eq('is_active',true).order('source_row_no',{ascending:true}));
      }else if(name==='fabric'){
        rows=await paged(()=>SB.from('fabric_cutting_info')
          .select('id,buyer,ewo,color_name,item_product_type,style_embellishment_type,pattern_update,color_order_qty,fabric_booking_qty,total_fabric_received,fabric_balance,fabric_stock_after_cut,cutable_qty,total_cut_qty,cutting_balance,cutting_percent,status,cutting_difficulties,pattern_received_date,replacement_receive_commitment_date')
          .order('id',{ascending:true}));
      }else if(name==='sewing'){
        const source=await paged(()=>SB.from('sewing_input_output')
          .select('id,ewo,color,line,line_no,total_input_qty,total_output_qty,total_wip_qty,total_reject_qty')
          .order('id',{ascending:true}));
        rows=source.map(r=>({
          ewo:r.ewo==null?'':String(r.ewo).replace(/\.0$/,'').trim(),
          color:r.color||'',line_no:Number(r.line_no)||lineNumber(r.line),
          input:r.total_input_qty==null||String(r.total_input_qty).trim()===''?null:N(r.total_input_qty),output:r.total_output_qty==null||String(r.total_output_qty).trim()===''?null:N(r.total_output_qty),
          wip:r.total_wip_qty==null||String(r.total_wip_qty).trim()===''?null:N(r.total_wip_qty),reject:r.total_reject_qty==null||String(r.total_reject_qty).trim()===''?null:N(r.total_reject_qty)
        }));
      }else if(name==='production'){
        const source=await paged(()=>SB.from('date_wise_production')
          .select('id,code,buyer,ewo,po_no,color,line,line_no,output_date,total_qty')
          .order('output_date',{ascending:true}).order('id',{ascending:true}));
        rows=source.map(r=>({
          id:r.id,code:r.code||'',buyer:r.buyer||'',
          ewo:r.ewo==null?'':String(r.ewo).replace(/\.0$/,'').trim(),
          po_no:r.po_no||'',color:r.color||'',line:r.line||'',
          line_no:Number(r.line_no)||lineNumber(r.line),output_date:r.output_date,total_qty:N(r.total_qty)
        }));
      }else throw Error('Unknown shared report: '+name);
      if(!current())throw Error('Shared report load superseded.');
      if(name==='gantt-cutting')GANTT_RFD_CUTTING=rows;
      if(name==='embellishment')GANTT_EMBELLISHMENT=rows;
      if(name==='fabric')FABRIC_CUTTING_DATA=rows;
      if(name==='sewing')SEWING_IO_DATA=rows;
      if(name==='production')DATE_WISE_PRODUCTION_DATA=rows;
      entry.loaded=true;entry.cached=false;entry.at=Date.now();
      setLoadChip('load-'+name,'ok',label+' ('+(Array.isArray(rows)?rows.length:rows.rows.length).toLocaleString()+')');
      finish({status:'loaded',requests,rows:Array.isArray(rows)?rows.length:rows.rows.length});
      return rows;
    }catch(error){
      const wasCurrent=current();
      // Cached facts remain available as context, but a failed live read cannot
      // mark the report ready or authorize fresh calculations from stale data.
      if(wasCurrent){
        SHARED_REPORT_LOADS.delete(name);
        setLoadChip('load-'+name,'err',label+' · load failed');
      }
      finish({status:wasCurrent?'failed':'discarded',requests});
      throw new Error(label+': '+(error?.message||error));
    }
  })();
  return entry.promise;
}

async function ensureSharedReports(names){
  await Promise.all(names.map(loadSharedReport));
}

function setSharedReportViewState(n,state,message=''){
  if(typeof document.querySelector!=='function')return;
  const slide=document.querySelector('.slide[data-logical-slide="'+Number(n)+'"]');
  if(!slide)return;
  slide.dataset.reportState=state;
  slide.dataset.reportMessage=message||(state==='error'?'Live report could not be verified. Reopen this slide or refresh to retry.':'Loading a consistent live report snapshot…');
}

function prepareSharedReportView(n){
  const names=sharedReportsForSlide(n);
  if(!names.length||sharedReportsReady(names)){setSharedReportViewState(n,'ready');return true;}
  if(!SITE_AUTH_USER||!canAccessSlide(n)||CURRENT_SLIDE!==n)return false;
  const progressive=Number(n)===7;
  if(SHARED_REPORT_VIEWS.has(n))return progressive;
  const generation=SITE_SESSION_GENERATION,userId=SITE_AUTH_USER.id;
  const entry={};SHARED_REPORT_VIEWS.set(n,entry);
  const current=()=>SHARED_REPORT_VIEWS.get(n)===entry&&generation===SITE_SESSION_GENERATION&&userId===SITE_AUTH_USER?.id&&CURRENT_SLIDE===n&&canAccessSlide(n);
  const body=document.getElementById(n===7?'s11-body':'s12-body');
  const columns=document.getElementById(n===7?'s11-head':'s12-tbl')?.querySelectorAll?.('th')?.length||1;
  setSharedReportViewState(n,progressive?'planning':'loading');
  const loading=n===7?'Loading Gantt reports…':'Loading Fabrics & Cutting reports…';
  if(body&&!progressive)body.innerHTML=`<tr><td colspan="${columns}" class="cen">${loading}</td></tr>`;
  ensureSharedReports(names).then(()=>{
    if(current()&&sharedReportsReady(names)){
      renderSlide(n);
      saveFastBootCache();
      void saveDashboardCache();
    }
  }).catch(error=>{
    if(!current())return;
    setSharedReportViewState(n,progressive?'planning-error':'error','WIP reports unavailable: '+(error?.message||error));
    if(progressive){renderSlide(n);setStatus(false,'WIP reports unavailable: '+(error?.message||error));return;}
    if(body)body.innerHTML=`<tr><td colspan="${columns}" class="cen">Report load failed. Reopen this slide or refresh to retry.</td></tr>`;
    setStatus(false,'Report load failed: '+(error?.message||error));
  }).finally(()=>{
    if(SHARED_REPORT_VIEWS.get(n)===entry)SHARED_REPORT_VIEWS.delete(n);
  });
  return progressive;
}

function fetchABPTargetFromSQL(){
  return readTinySetting('abp',()=>SB.from('abp_target').select('parameter_name,config')
    .eq('parameter_name','ABP_MATRIX_2026_27').maybeSingle());
}
