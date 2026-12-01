import {readFileSync,writeFileSync} from 'node:fs';
const sql=['202611170003_realtime.sql','202611170004_push.sql'].map(file=>
  readFileSync(new URL('../supabase/migrations/'+file,import.meta.url),'utf8').replace(/^begin;\s*/,'').replace(/commit;\s*$/,'')).join('\n');
const maintenance=readFileSync(new URL('../supabase/realtime-maintenance.sql',import.meta.url),'utf8');
writeFileSync(new URL('../supabase/activate-realtime.local.sql',import.meta.url),
  `-- Executar uma única vez no projeto Mobilidade, após as migrações anteriores.
-- Não repetir activate-routes.local.sql. Este arquivo não contém chaves.
begin;\n${sql}\n${maintenance}\ncommit;
select 'Tempo real ativado. Push aguarda vincular o projeto Expo e configurar os aparelhos.' as resultado;\n`,'utf8');
console.log('Gerado: supabase/activate-realtime.local.sql');
