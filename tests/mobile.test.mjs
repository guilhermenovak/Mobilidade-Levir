import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { createRequire } from 'node:module';
import { createPlacesSearch } from '../packages/client/places-search.mjs';
import {createMapHtml,mapPoints,parseMapMessage,serializeScript} from '../packages/client/mobile-map.mjs';
import {journeyKey,nearbyPoints} from '../packages/client/geo.mjs';
const require=createRequire(import.meta.url);

test('busca mobile envia apenas a chave Google e os campos necessários',async()=>{
  let sent;
  const search=createPlacesSearch({apiKey:'demo-test',fetcher:async(url,options)=>{sent={url,options};return new Response(JSON.stringify({places:[{id:'a',formattedAddress:'Rua de teste',location:{latitude:0,longitude:0}},{id:'bad',formattedAddress:'Sem GPS'}]}));}});
  const results=await search('Rua de teste');
  assert.deepEqual(results,[{id:'a',label:'Rua de teste',lat:0,lng:0}]);
  assert.equal(sent.options.headers.Authorization,undefined);
  assert.equal(sent.options.headers['X-Goog-Api-Key'],'demo-test');
  assert.equal(JSON.parse(sent.options.body).pageSize,5);
  assert.equal(sent.url,'https://places.googleapis.com/v1/places:searchText');
});
test('busca mobile valida entrada e não tenta outro serviço quando a cota acaba',async()=>{
  let calls=0;
  const search=createPlacesSearch({apiKey:'demo-test',fetcher:async()=>{calls++;return new Response('{}',{status:429});}});
  await assert.rejects(search('ab'),/3 e 160/);assert.equal(calls,0);
  await assert.rejects(search('Rua de teste'),/Limite de consultas/);assert.equal(calls,1);
  await assert.rejects(createPlacesSearch({apiKey:''})('Rua de teste'),/chave de mapas/);
});
test('cancelar a pesquisa impede o retorno de uma busca anterior',async()=>{
  const controller=new AbortController();
  const search=createPlacesSearch({apiKey:'demo-test',fetcher:async(_url,{signal})=>new Promise((_resolve,reject)=>{signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true});})});
  const promise=search('Rua de teste',{signal:controller.signal});controller.abort();
  await assert.rejects(promise,error=>error.name==='AbortError');
});
test('mapa mobile só recebe coordenadas válidas e mensagens limitadas',()=>{
  const points=mapPoints({origin:{label:'Origem',lat:0,lng:0},drivers:[{id:'a',lat:null,lng:null},{id:'b',name:'Motorista',lat:-23,lng:-46}]});
  assert.equal(points.length,2);assert.equal(points[1].id,'driver-b');
  assert.equal(parseMapMessage('{"type":"requestRide"}'),null);
  assert.equal(parseMapMessage('x'.repeat(3000)),null);
  assert.deepEqual(parseMapMessage('{"type":"ready","token":"ignored"}'),{type:'ready'});
  assert.equal(parseMapMessage(JSON.stringify({type:'error',message:'x'.repeat(600)})).message.length,240);
});
test('HTML do mapa não permite encerrar o script pela configuração',()=>{
  const malicious='</script><img src=x onerror=alert(1)>';
  const html=createMapHtml({apiKey:malicious});
  assert.equal(html.split('</script>').length,2);
  assert.ok(!html.includes(malicious));
  assert.ok(serializeScript({label:malicious}).includes('\\u003c'));
  const script=html.match(/<script>([\s\S]*)<\/script>/)[1];
  assert.doesNotThrow(()=>new Script(script));
});
test('estimativa mobile muda de identidade quando origem ou destino muda',()=>{
  const a={lat:-23,lng:-46,label:'A'},b={lat:-24,lng:-47,label:'B'};
  assert.notEqual(journeyKey(a,b),journeyKey(b,a));
  assert.equal(journeyKey(null,b),null);assert.equal(journeyKey({...a,lat:NaN},b),null);
  assert.equal(nearbyPoints(a,a),true);
});
test('configuração mobile separa APK de teste e distribuição de produção',()=>{
  const build=require('../apps/mobile/app.config.js');
  const names=['EXPO_PUBLIC_APP_ROLE','EXPO_PUBLIC_APP_VARIANT','EAS_BUILD_PROFILE','EXPO_PUBLIC_BACKEND','EXPO_PUBLIC_GOOGLE_MAPS_KEY_MODE','EXPO_PUBLIC_EAS_PROJECT_ID'];
  const previous=Object.fromEntries(names.map(name=>[name,process.env[name]]));
  try{
    names.forEach(name=>delete process.env[name]);
    const config={android:{},ios:{}};
    assert.equal(build({config}).android.package,'com.mobilidade.levir.passageiro.preview');
    process.env.EAS_BUILD_PROFILE='production';process.env.EXPO_PUBLIC_APP_VARIANT='production';process.env.EXPO_PUBLIC_BACKEND='supabase';
    assert.throws(()=>build({config}),/Demo Key/);
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY_MODE='standard';assert.equal(build({config}).android.package,'com.mobilidade.levir.passageiro');
  }finally{for(const name of names){if(previous[name]===undefined)delete process.env[name];else process.env[name]=previous[name];}}
});
