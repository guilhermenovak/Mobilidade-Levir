import {readConfig} from '../apps/api/config.mjs';
import {createPlacesSearch} from '../packages/client/places-search.mjs';
const {maps}=readConfig();
if(maps.keyMode!=='demo')throw new Error('Este diagnóstico foi preparado para a Demo Key de testes.');
const search=createPlacesSearch({apiKey:maps.browserKey});
const results=await search('Praca da Se, Sao Paulo, Brasil');
console.log(JSON.stringify({mode:maps.keyMode,results:results.length,coordinatesAvailable:results.some(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng))}));
