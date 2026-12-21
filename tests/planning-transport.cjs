const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
let failure='html',status=500;
const context={queueMicrotask,window:{},document:{baseURI:'https://fixture.invalid/'},location:{href:'https://fixture.invalid/'},URL,URLSearchParams,FormData,history:{replaceState(){}},sessionStorage:{setItem(){},removeItem(){}},
 fetch:async(url)=>url.searchParams.get('route')==='auth/session'?{status:200,json:async()=>({data:{csrf:'token',session:null}})}:{status,headers:{get:key=>key==='Content-Type'?(failure==='html'?'text/html':'application/json'):'fixture-request'},json:async()=>{throw Error('Truncated');}}};
vm.createContext(context);vm.runInContext(fs.readFileSync('mysql-api-client.js','utf8'),context);
(async()=>{const api=context.window.EKWLData.createClient();
 let result=await api.from('plan_daily').insert([{value:1}]);assert.equal(result.error.status,500);assert.equal(result.error.code,'NON_JSON_RESPONSE');assert.equal(result.error.retryable,true);assert.equal(result.error.request_id,'fixture-request');
 status=403;result=await api.from('plan_daily').insert([{}]);assert.equal(result.error.status,403);assert.equal(result.error.retryable,false);
 status=200;failure='truncated';result=await api.from('plan_daily').insert([{}]);assert.equal(result.error.retryable,true);assert.equal(result.error.code,'INCOMPLETE_RESPONSE');
 result=await api.from('site_users').update({});assert.equal(result.error.retryable,false);
 console.log('PASS planning transport preserves HTTP status/request IDs and unknown-commit recovery; permanent and unrelated errors are not retryable');
})().catch(e=>{console.error(e);process.exitCode=1});
