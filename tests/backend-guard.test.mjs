import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBackendGuard } from '../apps/web/src/backend-guard.mjs';

test('aba no modo demo bloqueia o envio quando servidor passou a Supabase',async()=>{
  let reloads=0, posts=0;
  const verify=createBackendGuard({backend:'demo'},async()=>({backend:'supabase',supabaseUrl:'https://project.supabase.co'}),()=>reloads++);
  if(await verify())posts++;
  assert.equal(posts,0);assert.equal(reloads,1);
  assert.equal(await verify(),false);assert.equal(reloads,1);
});
test('mesmo ambiente permite prosseguir sem recarregar',async()=>{
  const config={backend:'supabase',supabaseUrl:'https://project.supabase.co',supabasePublishableKey:'sb_publishable_example'};
  const verify=createBackendGuard(config,async()=>({...config}),()=>assert.fail('Não deveria recarregar'));
  assert.equal(await verify(),true);
});
test('troca de projeto ou chave também exige atualizar o cliente',async()=>{
  const config={backend:'supabase',supabaseUrl:'https://first.supabase.co',supabasePublishableKey:'sb_publishable_first'};
  for(const next of [{...config,supabaseUrl:'https://second.supabase.co'},{...config,supabasePublishableKey:'sb_publishable_second'}]){
    let reloaded=false;const verify=createBackendGuard(config,async()=>next,()=>{reloaded=true;});
    assert.equal(await verify(),false);assert.ok(reloaded);
  }
});
test('configuração inválida ou indisponível não permite enviar credenciais',async()=>{
  const verify=createBackendGuard({backend:'demo'},async()=>({}),()=>assert.fail('Não deveria recarregar'));
  await assert.rejects(verify(),/inválida/);
  let calls=0;
  const retry=createBackendGuard({backend:'demo'},async()=>{if(++calls===1)throw new Error('offline');return{backend:'demo'};},()=>assert.fail());
  await assert.rejects(retry(),/offline/);assert.equal(await retry(),true);
});
