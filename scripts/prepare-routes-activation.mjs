import { readFileSync, writeFileSync } from 'node:fs';
import { readConfig } from '../apps/api/config.mjs';
const config=readConfig();
if(config.backend!=='supabase') throw new Error('A ativação exige backend Supabase.');
const key=process.env.GOOGLE_ROUTES_SERVER_KEY || (config.maps.keyMode==='demo' ? config.maps.browserKey : '');
if(!/^[A-Za-z0-9_-]{20,120}$/.test(key)) throw new Error('Configure uma chave válida de servidor para o Google Routes.');
const migration=readFileSync(new URL('../supabase/migrations/202611170002_routes.sql',import.meta.url),'utf8');
const maintenance=readFileSync(new URL('../supabase/routes-maintenance.sql',import.meta.url),'utf8');
const sql=`-- Projeto esperado: ${new URL(config.supabaseUrl).hostname.split('.')[0]}
-- Executar uma única vez no SQL Editor, depois da migração 001. Não contém dados fictícios nem reset.
-- Contém a chave Google local: não compartilhar este arquivo.
${migration.replace(/^begin;\s*/,'begin;\n').replace(/commit;\s*$/,'')}
insert into private.routing_config(singleton,api_key) values(true,'${key}');
${maintenance}
commit;
select 'Rotas ativadas. Atualize a web e use o novo APK.' as resultado;
`;
writeFileSync(new URL('../supabase/activate-routes.local.sql',import.meta.url),sql,'utf8');
console.log(JSON.stringify({file:'supabase/activate-routes.local.sql',project:new URL(config.supabaseUrl).hostname.split('.')[0],mapsMode:config.maps.keyMode}));
