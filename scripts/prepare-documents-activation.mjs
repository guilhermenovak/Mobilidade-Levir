import {readFileSync,writeFileSync} from 'node:fs';
const migration=readFileSync(new URL('../supabase/migrations/202611170005_documents.sql',import.meta.url),'utf8');
writeFileSync(new URL('../supabase/activate-documents.local.sql',import.meta.url),
  '-- Executar uma única vez, depois da etapa 1. Não repetir os scripts de rotas/Realtime.\n'+migration+"\nselect 'Documentos ativados. CNH e CRLV aprovados são necessários para novas liberações.' as resultado;\n",'utf8');
console.log('Gerado: supabase/activate-documents.local.sql');
