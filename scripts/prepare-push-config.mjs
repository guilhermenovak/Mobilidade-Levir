import {readFileSync,writeFileSync} from 'node:fs';
let app;
try {app=JSON.parse(readFileSync(new URL('../apps/mobile/app.json',import.meta.url),'utf8'));} catch {app={};}
const id=process.env.EXPO_PUBLIC_EAS_PROJECT_ID||app.expo?.extra?.eas?.projectId;
if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id||'')) throw new Error('Vincule o projeto Expo e configure EXPO_PUBLIC_EAS_PROJECT_ID antes de ativar o push.');
const accessToken=process.env.EXPO_PUSH_ACCESS_TOKEN;
const literal=value=>value?"'"+value.replace(/'/g,"''")+"'":'null';
writeFileSync(new URL('../supabase/configure-push.local.sql',import.meta.url),
`-- Configuração privada. Não compartilhar nem versionar.
begin;
insert into private.push_config(singleton,project_id,enabled,access_token) values(true,${literal(id)},true,${literal(accessToken)})
on conflict(singleton) do update set project_id=excluded.project_id,enabled=excluded.enabled,access_token=excluded.access_token;
commit;
select 'Push configurado. Permita os avisos na nova build instalada em cada aparelho.' as resultado;
`,'utf8');
console.log('Gerado: supabase/configure-push.local.sql');
