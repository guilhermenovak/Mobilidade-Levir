import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {requireAppRole} from '../packages/client/app-role.mjs';
const require=createRequire(import.meta.url);
const {mobileVariant}=require('../apps/mobile/build-variants.cjs');
const configure=require('../apps/mobile/app.config.js');
test('dois aplicativos e ambientes possuem identificadores e links exclusivos',()=>{
  const variants=['passenger','driver'].flatMap(role=>['preview','production'].map(stage=>mobileVariant(role,stage)));
  assert.equal(new Set(variants.map(value=>value.applicationId)).size,4);
  assert.equal(new Set(variants.map(value=>value.scheme)).size,4);
  const authConfig=readFileSync(new URL('../supabase/config.toml',import.meta.url),'utf8');
  for(const variant of variants) for(const path of ['callback','reset']) assert.ok(authConfig.includes(`${variant.scheme}://auth/${path}`));
  assert.equal(mobileVariant('passenger').name,'Mobilidade Passageiro Teste');
  assert.equal(mobileVariant('driver','production').name,'Mobilidade Motorista');
  assert.throws(()=>mobileVariant('admin'),/APP_ROLE/);
  assert.throws(()=>mobileVariant('driver','invalid'),/APP_VARIANT/);
});
test('cada app aceita apenas seu perfil, inclusive sessões restauradas',()=>{
  requireAppRole('passenger','passenger');requireAppRole('driver','driver');
  assert.throws(()=>requireAppRole('driver','passenger'),/Mobilidade Motorista/);
  assert.throws(()=>requireAppRole('passenger','driver'),/Mobilidade Passageiro/);
  assert.throws(()=>requireAppRole('admin','driver'),/painel web/);
  assert.throws(()=>requireAppRole('passenger',undefined),/configurada/);
});
test('perfis EAS selecionam a identidade correta mantendo o projeto Expo',()=>{
  const eas=JSON.parse(readFileSync(new URL('../apps/mobile/eas.json',import.meta.url),'utf8'));
  const names=['EXPO_PUBLIC_APP_ROLE','EXPO_PUBLIC_APP_VARIANT','EAS_BUILD_PROFILE','EXPO_PUBLIC_BACKEND','EXPO_PUBLIC_GOOGLE_MAPS_KEY_MODE','EXPO_PUBLIC_EAS_PROJECT_ID','GOOGLE_SERVICES_JSON','GOOGLE_SERVICES_JSON_DRIVER','GOOGLE_SERVICES_JSON_PASSENGER','EXPO_PUBLIC_DISTRIBUTION_TARGET'];
  const previous=Object.fromEntries(names.map(name=>[name,process.env[name]]));
  try {
    names.forEach(name=>delete process.env[name]);
    process.env.EXPO_PUBLIC_BACKEND='supabase';process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY_MODE='standard';
    const projectId='6a228736-f3d9-413e-83e5-0b0ae5f47af3';
    for(const role of ['passenger','driver']) for(const stage of ['preview','production']) {
      const profile=eas.build[`${role}-${stage}`];
      Object.assign(process.env,profile.env,{EAS_BUILD_PROFILE:`${role}-${stage}`});
      const result=configure({config:{extra:{eas:{projectId}}}});
      const expected=mobileVariant(role,stage);
      assert.equal(result.name,expected.name);assert.equal(result.android.package,expected.applicationId);
      assert.equal(result.ios.bundleIdentifier,expected.applicationId);assert.equal(result.scheme,expected.scheme);
      assert.equal(result.extra.appRole,role);assert.equal(result.extra.eas.projectId,projectId);
      const [,location]=result.plugins.find(plugin=>Array.isArray(plugin)&&plugin[0]==='expo-location');
      assert.equal(location.isIosBackgroundLocationEnabled,role==='driver');
      assert.equal(location.isAndroidBackgroundLocationEnabled,role==='driver');
      assert.equal(location.isAndroidForegroundServiceEnabled,role==='driver');
    }
    process.env.EXPO_PUBLIC_APP_VARIANT='preview';process.env.EAS_BUILD_PROFILE='passenger-preview';process.env.EXPO_PUBLIC_APP_ROLE='passenger';
    assert.equal(configure({config:{android:{googleServicesFile:'driver-only.json'}}}).android.googleServicesFile,undefined);
  } finally {for(const name of names){if(previous[name]===undefined)delete process.env[name];else process.env[name]=previous[name];}}
});

test('TestFlight usa assinatura store, identificadores finais e separa beta da publicação pública',()=>{
  const names=['EXPO_PUBLIC_APP_ROLE','EXPO_PUBLIC_APP_VARIANT','EAS_BUILD_PROFILE','EXPO_PUBLIC_BACKEND','EXPO_PUBLIC_GOOGLE_MAPS_KEY_MODE','EXPO_PUBLIC_DISTRIBUTION_TARGET'];
  const previous=Object.fromEntries(names.map(name=>[name,process.env[name]]));
  const eas=JSON.parse(readFileSync(new URL('../apps/mobile/eas.json',import.meta.url),'utf8'));
  const resolve=name=>{const profile=eas.build[name];return profile.extends?{...resolve(profile.extends),...profile,env:{...resolve(profile.extends).env,...profile.env}}:profile;};
  try {
    names.forEach(name=>delete process.env[name]);process.env.EXPO_PUBLIC_BACKEND='supabase';process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY_MODE='demo';
    for(const role of ['passenger','driver']) {
      const name=`${role}-testflight`,profile=resolve(name);
      assert.equal(profile.distribution,'store');assert.equal(profile.environment,'preview');assert.equal(profile.autoIncrement,true);assert.equal(profile.ios.simulator,false);
      Object.assign(process.env,profile.env,{EAS_BUILD_PROFILE:name});
      const config=configure({config:{}});
      assert.equal(config.ios.bundleIdentifier,mobileVariant(role,'production').applicationId);assert.match(config.name,/ Beta$/);
      assert.equal(config.extra.distributionTarget,'testflight');assert.equal(config.ios.config.usesNonExemptEncryption,false);
    }
    delete process.env.EXPO_PUBLIC_DISTRIBUTION_TARGET;
    process.env.EAS_BUILD_PROFILE='driver-production';
    assert.throws(()=>configure({config:{}}),/Demo Key/);
    process.env.EXPO_PUBLIC_DISTRIBUTION_TARGET='testflight';
    assert.throws(()=>configure({config:{}}),/perfil específico/);
  } finally {for(const name of names){if(previous[name]===undefined)delete process.env[name];else process.env[name]=previous[name];}}
});
