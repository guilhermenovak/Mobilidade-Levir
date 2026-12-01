import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canAcceptOffer,driverNextAction,driverOverview} from '../packages/client/driver-home.mjs';

test('resumo do motorista não conta ofertas nem viagens e saldos de outro motorista',()=>{
  const user={id:'d',approved:true,online:true};
  const rides=[{driverId:'d',status:'COMPLETED'},{driverId:'d',status:'CANCELLED'},{driverId:'other',status:'COMPLETED'},{driverId:null,status:'SEARCHING'},{driverId:'d',status:'ACCEPTED'}];
  const summary=driverOverview(user,rides,[{driverId:'d',netCents:1000},{driverId:'other',netCents:9000},{netCents:400}]);
  assert.equal(summary.completed,1);assert.equal(summary.balance,1400);assert.equal(summary.active.status,'ACCEPTED');assert.equal(summary.status,'Você está online');
  assert.equal(driverOverview({...user,approved:false},[],[]).status,'Em análise');
  assert.equal(driverOverview({...user,online:false},[],[]).status,'Você está offline');
});
test('cartão de chamada só libera aceite para motorista aprovado online sem corrida ativa',()=>{
  const user={role:'driver',approved:true,online:true},ride={status:'SEARCHING',driverId:null};
  assert.equal(canAcceptOffer(user,ride,null),true);
  for(const actor of [{...user,role:'passenger'},{...user,approved:false},{...user,online:false}]) assert.equal(canAcceptOffer(actor,ride,null),false);
  assert.equal(canAcceptOffer(user,ride,{id:'active'}),false);
  assert.equal(canAcceptOffer(user,{...ride,status:'CANCELLED'},null),false);
  assert.equal(canAcceptOffer(user,{...ride,driverId:'other'},null),false);
});
test('ações do painel mantêm a sequência aceite, chegada, início e finalização',()=>{
  assert.equal(driverNextAction('SEARCHING'),null);
  assert.deepEqual(driverNextAction('ACCEPTED'),{status:'ARRIVED',label:'Cheguei ao local'});
  assert.deepEqual(driverNextAction('ARRIVED'),{status:'IN_PROGRESS',label:'Iniciar corrida'});
  assert.deepEqual(driverNextAction('IN_PROGRESS'),{status:'COMPLETED',label:'Finalizar corrida'});
  assert.equal(driverNextAction('COMPLETED'),null);assert.equal(driverNextAction('CANCELLED'),null);
});
