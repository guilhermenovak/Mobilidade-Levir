import {readConfig} from '../apps/api/config.mjs';
const config=readConfig();
if(config.backend!=='supabase')throw new Error('Configure o backend Supabase.');
const result=await fetch(`${config.supabaseUrl}/rest/v1/rpc/realtime_status`,{
  method:'POST',headers:{apikey:config.supabasePublishableKey,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000),
});
const body=await result.json();
const protectedRpc=[401,403].includes(result.status)&&body.code==='42501';
console.log(JSON.stringify({realtimeRpcInstalled:protectedRpc,anonymousAccessBlocked:protectedRpc,status:result.status,code:body.code}));
if(!protectedRpc)process.exitCode=1;
