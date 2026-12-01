import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {isIP} from 'node:net';
const host=process.argv[2];
if(isIP(host)!==4||host==='127.0.0.1'||host==='0.0.0.0') throw new Error('Informe o IPv4 da rede local mostrado pelo Expo CLI.');
const require=createRequire(new URL('../apps/mobile/node_modules/expo/node_modules/@expo/cli/package.json',import.meta.url));
const {toQR}=require('toqr');const {PNG}=require('pngjs');
const directory=new URL('../artifacts/expo-go/',import.meta.url);mkdirSync(directory,{recursive:true});
const apps=[{role:'passenger',name:'Mobilidade Passageiro',file:'passageiro',port:8081},{role:'driver',name:'Mobilidade Motorista',file:'motorista',port:8082}];
for(const app of apps) {
  const response=await fetch(`http://127.0.0.1:${app.port}`,{headers:{'expo-platform':'android',accept:'application/expo+json'},signal:AbortSignal.timeout(15000)});
  if(!response.ok) throw new Error(`Inicie o servidor de ${app.name}.`);
  const manifest=await response.json();
  if(manifest.extra?.expoClient?.extra?.appRole!==app.role) throw new Error(`Perfil incorreto na porta ${app.port}.`);
  app.url=`exp://${host}:${app.port}`;
  const cells=toQR(app.url),size=Math.sqrt(cells.length),scale=12,padding=4;
  const png=new PNG({width:(size+padding*2)*scale,height:(size+padding*2)*scale});
  for(let y=0;y<png.height;y++)for(let x=0;x<png.width;x++) {
    const row=Math.floor(y/scale)-padding,column=Math.floor(x/scale)-padding;
    const dark=row>=0&&row<size&&column>=0&&column<size&&cells[row*size+column];
    const offset=(y*png.width+x)*4;png.data.fill(dark?0:255,offset,offset+3);png.data[offset+3]=255;
  }
  writeFileSync(new URL(`${app.file}.png`,directory),PNG.sync.write(png));
  console.log(`${app.name}: ${app.url}`);
}
writeFileSync(new URL('index.html',directory),`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mobilidade · Expo Go</title><style>body{font:16px system-ui;background:#f6f7f2;color:#183727;margin:32px auto;max-width:960px;padding:20px}main{display:flex;flex-wrap:wrap;gap:24px}article{background:white;border:1px solid #dce7d2;border-radius:16px;padding:24px;flex:1;min-width:270px;text-align:center}img{width:100%;max-width:330px}a{color:#22734f}p{line-height:1.6}</style><h1>Teste no Expo Go</h1><p>Instale o Expo Go compatível com SDK 58 e conecte o celular ao mesmo Wi-Fi deste computador. No iPhone, use a mesma conta Expo da CLI. Escaneie o QR com a câmera do iPhone ou com o leitor do Expo Go no Android.</p><main>${apps.map(app=>`<article><h2>${app.name}</h2><img src="${app.file}.png" alt="QR code ${app.name}"><p><a href="${app.url}">${app.url}</a></p></article>`).join('')}</main><p>Os servidores e o computador precisam continuar ligados. GPS em segundo plano e push remoto exigem uma build própria instalada. Para confirmar a corrida completa, use contas distintas de passageiro e motorista aprovado.</p><p>Se o endereço IP mudar, gere estes QR codes novamente com <code>node scripts/expo-go-qr.mjs NOVO_IP</code>.</p></html>`,'utf8');
