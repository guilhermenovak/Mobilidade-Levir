import {writeFileSync} from 'node:fs';
process.loadEnvFile(new URL('../apps/mobile/.env',import.meta.url));
const names=['EXPO_PUBLIC_BACKEND','EXPO_PUBLIC_SUPABASE_URL','EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY','EXPO_PUBLIC_PHONE_AUTH_ENABLED','EXPO_PUBLIC_GOOGLE_MAPS_BROWSER_KEY','EXPO_PUBLIC_GOOGLE_MAPS_KEY_MODE','EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID','EXPO_PUBLIC_EAS_PROJECT_ID'];
if(process.env.EXPO_PUBLIC_BACKEND!=='supabase')throw new Error('Configure o backend Supabase antes de preparar o TestFlight.');
for(const name of ['EXPO_PUBLIC_SUPABASE_URL','EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY','EXPO_PUBLIC_GOOGLE_MAPS_BROWSER_KEY'])if(!process.env[name])throw new Error(`Configuração ausente: ${name}`);
const entries=names.filter(name=>process.env[name]!==undefined).map(name=>`${name}=${JSON.stringify(process.env[name])}`);
writeFileSync(new URL('../apps/mobile/.env.testflight.public',import.meta.url),entries.join('\n')+'\n','utf8');
console.log(JSON.stringify({file:'apps/mobile/.env.testflight.public',variables:names.filter(name=>process.env[name]!==undefined),valuesPrinted:false}));
