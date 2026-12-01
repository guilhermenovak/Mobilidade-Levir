import {readConfig} from '../apps/api/config.mjs';
const config=readConfig();
if(config.backend!=='supabase')throw new Error('Configure o backend Supabase.');
const response=await fetch(`${config.supabaseUrl}/rest/v1/rpc/list_driver_documents`,{method:'POST',headers:{apikey:config.supabasePublishableKey,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000)});
const body=await response.json();
const installed=[401,403].includes(response.status)&&body.code==='42501';
console.log(JSON.stringify({documentsRpcInstalled:installed,anonymousAccessBlocked:installed,status:response.status,code:body.code}));
if(!installed)process.exitCode=1;
