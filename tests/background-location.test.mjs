import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBackgroundTracker} from '../packages/client/background-location.mjs';

function setup(overrides={}) {
  const env={owner:null,userId:'d',actor:{id:'d',role:'driver',approved:true,online:true},sent:[],running:false,time:1000000};
  const deps={readOwner:async()=>env.owner,writeOwner:async value=>{env.owner=value;},sessionUser:async()=>env.userId,
    loadActor:async()=>env.actor,send:async point=>{env.sent.push(point);},startNative:async()=>{env.running=true;},stopNative:async()=>{env.running=false;},now:()=>env.time,...overrides};
  return {env,deps,tracker:createBackgroundTracker(deps),point:(extra={})=>({lat:-23.55,lng:-46.63,accuracy:15,timestamp:env.time,...extra})};
}
test('GPS em segundo plano exige consentimento, conta correta e motorista aprovado online',async()=>{
  const {env,tracker,point}=setup();
  assert.equal(await tracker.publish([point()]),false);
  assert.equal(env.sent.length,0);
  for(const actor of [{id:'d',role:'passenger',approved:true,online:true},{id:'d',role:'driver',approved:false,online:true},{id:'d',role:'driver',approved:true,online:false},{id:'other',role:'driver',approved:true,online:true}]) {
    env.actor=actor;
    await assert.rejects(tracker.start('d'),/motorista aprovada/);
    assert.equal(env.owner,null);assert.equal(env.running,false);
  }
});
test('lote envia só a leitura recente mais nova e precisa, sem histórico ou duplicação',async()=>{
  const {env,tracker,point}=setup();await tracker.start('d');
  assert.equal(await tracker.publish([point({timestamp:env.time-300000}),point({accuracy:150}),point({accuracy:null}),point({lat:100}),point({timestamp:env.time+60000})]),false);
  await tracker.publish([point({lat:1,timestamp:env.time-1000}),point({lat:2})]);
  assert.deepEqual(env.sent,[{lat:2,lng:-46.63}]);
  await tracker.publish([point()]);env.time+=5000;await tracker.publish([point()]);
  assert.equal(env.sent.length,1);
  env.time+=5000;await tracker.publish([point()]);assert.equal(env.sent.length,2);
  assert.deepEqual(Object.keys(env.owner).sort(),['lastTimestamp','userId']);
});
test('offline, reprovação e troca de conta revogam a tarefa antes de transmitir',async()=>{
  for(const change of [env=>{env.actor.online=false;},env=>{env.actor.approved=false;},env=>{env.userId='other';},env=>{env.userId=null;}]) {
    const {env,tracker,point}=setup();await tracker.start('d');change(env);
    assert.equal(await tracker.publish([point()]),false);
    assert.equal(env.running,false);assert.equal(env.owner,null);assert.equal(env.sent.length,0);
  }
});
test('parar cancela leitura aguardando rede e impede a transmissão após logout',async()=>{
  let release,entered;
  const waiting=new Promise(resolve=>{entered=resolve;});
  const {env,deps,point}=setup();
  const tracker=createBackgroundTracker({...deps,loadActor:async()=>{entered();return new Promise(resolve=>{release=()=>resolve(env.actor);});}});
  // Simulate a task restored in a headless runtime.
  env.owner={userId:'d',lastTimestamp:0};env.running=true;
  const publishing=tracker.publish([point()]);await waiting;
  const stopping=tracker.stop();release();
  assert.equal(await publishing,false);await stopping;
  assert.equal(env.sent.length,0);assert.equal(env.owner,null);assert.equal(env.running,false);
});
test('falha de rede não persiste coordenadas; nova leitura pode recuperar o envio',async()=>{
  const {env,deps,point}=setup();let failing=true;
  const tracker=createBackgroundTracker({...deps,send:async value=>{if(failing)throw new Error('offline');env.sent.push(value);}});
  await tracker.start('d');await assert.rejects(tracker.publish([point()]),/offline/);
  assert.equal(env.owner.lastTimestamp,0);failing=false;env.time+=10000;
  await tracker.publish([point({lat:3})]);assert.deepEqual(env.sent,[{lat:3,lng:-46.63}]);
});
test('falha ao iniciar limpa consentimento e tarefa; parada concorrente cancela ativação',async()=>{
  const {env,deps}=setup();
  const broken=createBackgroundTracker({...deps,startNative:async()=>{env.running=true;throw new Error('permission');}});
  await assert.rejects(broken.start('d'),/permission/);assert.equal(env.owner,null);assert.equal(env.running,false);
  let release,entered;const waiting=new Promise(resolve=>{entered=resolve;});
  const racing=createBackgroundTracker({...deps,startNative:async()=>{entered();await new Promise(resolve=>{release=resolve;});env.running=true;}});
  const starting=racing.start('d');await waiting;const stopping=racing.stop();release();
  assert.equal(await starting,false);await stopping;assert.equal(env.owner,null);assert.equal(env.running,false);
});
test('falha ao apagar consentimento ainda tenta encerrar o serviço nativo',async()=>{
  const {env,deps}=setup();env.running=true;
  const tracker=createBackgroundTracker({...deps,writeOwner:async()=>{throw new Error('storage');}});
  await assert.rejects(tracker.stop(),/storage/);assert.equal(env.running,false);
});
