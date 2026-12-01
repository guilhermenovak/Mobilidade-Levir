import {readConfig} from '../apps/api/config.mjs';
const config=readConfig();
if(config.backend!=='supabase') throw new Error('Configure o backend Supabase.');
const response=await fetch(`${config.supabaseUrl}/rest/v1/rpc/ride_route`,{
  method:'POST',headers:{apikey:config.supabasePublishableKey,'Content-Type':'application/json'},
  body:JSON.stringify({p_ride_id:'00000000-0000-0000-0000-000000000000'}),signal:AbortSignal.timeout(15000),
});
const result=await response.json();
const installed=[401,403].includes(response.status)&&result.code==='42501';
console.log(JSON.stringify({routeRpcInstalled:installed,anonymousAccessBlocked:installed,status:response.status,code:result.code}));
if(!installed) process.exitCode=1;
