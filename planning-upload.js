/* Source-keyed planning writes can safely replay a committed response. */
let PLANNING_UPLOAD_BUSY=false,PLANNING_UPLOAD_TOKEN=0,PLANNING_UPLOAD_RECOVERY=null;
function resetPlanningUpload(){++PLANNING_UPLOAD_TOKEN;PLANNING_UPLOAD_BUSY=false;PLANNING_UPLOAD_RECOVERY=null;const button=document.getElementById('planning-upload-button'),file=document.getElementById('sb-csv-file');if(button)button.disabled=false;if(file){file.disabled=false;file.value='';}const fresh=document.getElementById('planning-upload-fresh'),message=document.getElementById('sb-upload-msg');if(fresh)fresh.hidden=true;if(message)message.textContent='';}
function planningTransient(error){return error?.retryable===true||error?.status==null||error.status>=500||[408,429].includes(error.status);}
async function planningPause(attempt){await new Promise(resolve=>setTimeout(resolve,Math.min(1500,400*(attempt+1))));}
async function planningWriteRows(table,rows,fields,current){
 for(let attempt=0;attempt<3;attempt++){
  if(!current())throw Error('Session changed; planning upload stopped.');
  const result=await SB.from(table).insert(rows).select(fields);
  if(!current())throw Error('Session changed; planning upload stopped.');
  if(!result.error){if(!Array.isArray(result.data)||result.data.length!==rows.length)throw Error('Planning chunk response count did not match. Retry the same CSV.');return result.data;}
  if(!planningTransient(result.error)||result.error.status===429)throw result.error;
  // A failed response may already have committed. Identity-checked subchunks
  // safely recover IDs/cells while lowering hosting work per request.
  if(rows.length>25){const middle=Math.ceil(rows.length/2);return [...await planningWriteRows(table,rows.slice(0,middle),fields,current),...await planningWriteRows(table,rows.slice(middle),fields,current)];}
  if(attempt===2)throw result.error;await planningPause(attempt);
 }
}
async function planningComplete(id,current){
 for(let attempt=0;attempt<3;attempt++){
  if(!current())throw Error('Session changed; planning upload stopped.');
  const result=await SB.from('plan_uploads').update({status:'complete'}).eq('id',id);
  if(!current())throw Error('Session changed; planning upload stopped.');
  if(!result.error)return;
  if(!planningTransient(result.error)||attempt===2)throw result.error;await planningPause(attempt);
 }
}
function validatePlanningUpload(rows,dateFields){
 const missing=['Buyer','Line #','EWO','Criteria','Total'].filter(k=>!Object.hasOwn(rows[0]||{},k));
 if(missing.length)throw Error('Planning CSV is missing required columns: '+missing.join(', ')+'.');
 if(!rows.some(r=>r.Buyer&&r['Line #']&&r.EWO&&String(r.Criteria).trim()==='Plan/Day'))throw Error('No usable Plan/Day records. Check Buyer, Line #, EWO and Criteria in the CSV.');
 if(!Number.isSafeInteger(rows.length*dateFields.length)||!dateFields.length)throw Error('Planning daily grid is invalid.');
}
async function findPlanningStage(user,file,month,planningId,rows,days){
 let query=SB.from('plan_uploads').select('id,file_name,row_count,expected_daily_rows,planning_month,planning_id,sequence_no,status,uploaded_by').eq('status','processing').eq('uploaded_by',user.id).eq('file_name',file.name).eq('planning_month',month+'-01').eq('row_count',rows).eq('expected_daily_rows',rows*days);
 if(planningId)query=query.eq('planning_id',planningId);
 const {data,error}=await query.order('uploaded_at',{ascending:false}).limit(1);if(error)throw error;return data?.[0]||null;
}
