/* Factory-wide name rules use the existing SQL master-settings store. */
const PLANNING_MAPPING_KEY='planning_name_mapping_v1';
function planningNameKey(value){return String(value??'').trim().replace(/\s+/g,' ').toLowerCase();}
function planningValidateNameMappings(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Saved planning name mapping is invalid.');
 const result={buyers:[],items:[],sheet:value.sheet??'Plan'};if(typeof result.sheet!=='string'||!result.sheet.trim()||result.sheet.length>31)throw Error('Plan sheet name must contain 1–31 characters.');result.sheet=result.sheet.trim();for(const kind of ['buyers','items']){
  const rows=value[kind]??[];if(!Array.isArray(rows)||rows.length>200)throw Error('Use at most 200 '+kind+' mapping rules.');
  const seen=new Set();for(const row of rows){
   if(!Array.isArray(row)||row.length!==2||row.some(v=>typeof v!=='string'||!v.trim()||v.length>255))throw Error('Each mapping needs a source and dashboard name (maximum 255 characters).');
   const source=row[0].trim(),target=row[1].trim(),key=planningNameKey(source);if(seen.has(key))throw Error('Duplicate '+kind+' source name: '+source);seen.add(key);result[kind].push([source,target]);
  }
 }return result;
}
async function loadPlanningNameMappings(){
 const {data,error}=await SB.from('dashboard_master_settings').select('setting_key,setting_value').eq('setting_key',PLANNING_MAPPING_KEY).maybeSingle();if(error)throw error;
 if(!data)return {buyers:[],items:[],sheet:'Plan'};let value;try{value=JSON.parse(data.setting_value);}catch(_){throw Error('Saved planning mapping cannot be read. Correct it in Permanent Buyer / Item name mapping.');}return planningValidateNameMappings(value);
}
function applyPlanningNameMappings(rows,mappings){
 mappings=planningValidateNameMappings(mappings);const buyers=new Map(mappings.buyers.map(([a,b])=>[planningNameKey(a),b])),items=new Map(mappings.items.map(([a,b])=>[planningNameKey(a),b]));
 const knownBuyers=['Tommy','CK','Bestseller','M&S','Ralph Lauren','Varner','J.Crew'];
 for(const row of rows){
  const buyer=String(row.Buyer??'').trim();row.Buyer=buyers.get(planningNameKey(buyer))??knownBuyers.find(x=>planningNameKey(x)===planningNameKey(buyer))??buyer;
  for(const field of ['Product Type','Product'])if(row[field]!==undefined&&String(row[field]).trim())row[field]=items.get(planningNameKey(row[field]))??dashboardStyle(row[field]);
 }return rows;
}
function planningMappingTextRules(text){return String(text).split(/\r?\n/).filter(line=>line.trim()).map((line,i)=>{const match=/^(.+?)\s*(?:=>|=|→)\s*(.+)$/.exec(line);if(!match)throw Error('Line '+(i+1)+': use source name = dashboard name.');return [match[1].trim(),match[2].trim()];});}
function resetPlanningMappingEditor(){for(const id of ['planning-buyer-mappings','planning-item-mappings','planning-sheet-name','planning-mapping-msg']){const node=document.getElementById(id);if(node){node.value='';node.textContent='';}}const details=document.getElementById('planning-mapping-settings');if(details)details.open=false;}
async function loadPlanningMappingEditor(){
 const generation=SITE_SESSION_GENERATION,owner=SITE_AUTH_USER?.id,current=()=>generation===SITE_SESSION_GENERATION&&owner===SITE_AUTH_USER?.id;
 try{const rules=await loadPlanningNameMappings();if(!current())return;document.getElementById('planning-sheet-name').value=rules.sheet;document.getElementById('planning-sheet-name').readOnly=!siteHasPerm('admin_settings');for(const [kind,id] of [['buyers','planning-buyer-mappings'],['items','planning-item-mappings']]){const node=document.getElementById(id);node.value=rules[kind].map(([a,b])=>a+' = '+b).join('\n');node.readOnly=!siteHasPerm('admin_settings');}sbMsg('planning-mapping-msg',siteHasPerm('admin_settings')?'Saved rules apply automatically to every new plan.':'Saved rules apply automatically. An admin can edit these rules.');}
 catch(error){if(current())sbMsg('planning-mapping-msg',error.message,false);}
}
async function savePlanningMappingEditor(){
 if(!requireSitePerm('admin_settings','Permanent planning mapping'))return;if(PLANNING_UPLOAD_BUSY){sbMsg('planning-mapping-msg','Wait for the current upload to finish.',false);return;}
 const generation=SITE_SESSION_GENERATION,owner=SITE_AUTH_USER?.id,current=()=>generation===SITE_SESSION_GENERATION&&owner===SITE_AUTH_USER?.id;
 try{const rules=planningValidateNameMappings({sheet:document.getElementById('planning-sheet-name').value||'Plan',buyers:planningMappingTextRules(document.getElementById('planning-buyer-mappings').value),items:planningMappingTextRules(document.getElementById('planning-item-mappings').value)});await saveDashboardMasterSetting(PLANNING_MAPPING_KEY,JSON.stringify(rules));if(current())sbMsg('planning-mapping-msg','Saved permanently to SQL. Future plan uploads will use these names automatically.',true);}
 catch(error){if(current())sbMsg('planning-mapping-msg',error.message,false);}
}
