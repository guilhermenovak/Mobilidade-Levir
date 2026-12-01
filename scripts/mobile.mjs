import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const [role,...args]=process.argv.slice(2);
if(!['passenger','driver'].includes(role)||!args.length) throw new Error('Uso: node scripts/mobile.mjs passenger|driver <comando Expo>');
const child=spawn(process.execPath,[fileURLToPath(new URL('../apps/mobile/node_modules/expo/bin/cli',import.meta.url)),...args],{
  cwd:fileURLToPath(new URL('../apps/mobile/',import.meta.url)),stdio:'inherit',env:{...process.env,EXPO_PUBLIC_APP_ROLE:role},
});
child.on('exit',code=>{process.exitCode=code??1;});
child.on('error',error=>{console.error(error.message);process.exitCode=1;});
