import { readConfig } from '../apps/api/config.mjs';

const {maps}=readConfig();
if(!maps.enabled)throw new Error('Configure GOOGLE_MAPS_BROWSER_KEY no arquivo .env.');
const sdkUrl=new URL('https://maps.googleapis.com/maps/api/js');
sdkUrl.search=new URLSearchParams({key:maps.browserKey,v:'weekly',loading:'async',libraries:'maps,marker,places',language:'pt-BR',region:'BR'});
const sdk=await fetch(sdkUrl,{headers:{Referer:'http://127.0.0.1:3001/'},signal:AbortSignal.timeout(20000)});
await sdk.text();
// IDs Only: verifica acesso ao serviço sem solicitar campos cobrados de detalhes.
const places=await fetch('https://places.googleapis.com/v1/places:searchText',{
  method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':maps.browserKey,'X-Goog-FieldMask':'places.id',Referer:'http://127.0.0.1:3001/'},
  body:JSON.stringify({textQuery:'Praca da Se, Sao Paulo, Brasil',pageSize:1,languageCode:'pt-BR'}),signal:AbortSignal.timeout(20000),
});
const result=await places.json();
console.log(JSON.stringify({keyMode:maps.keyMode,sdk:{status:sdk.status},places:{status:places.status,resultCount:result.places?.length || 0,error:result.error?{status:result.error.status,message:result.error.message}:undefined},visualValidation:'pending'},null,2));
if(!sdk.ok||!places.ok)process.exitCode=1;
