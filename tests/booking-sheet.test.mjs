import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {sheetStops,releaseSheet,recentRideDestinations} from '../packages/client/booking-sheet.mjs';
import {createMapHtml} from '../packages/client/mobile-map.mjs';

test('painel tem paradas dentro da tela, incluindo teclado aberto e áreas seguras',()=>{
  for(const height of [280,568,667,844,1024]) {
    const stops=sheetStops(height,47,34);
    assert.ok(stops.expanded>=0&&stops.expanded<=stops.preview);
    assert.ok(stops.preview<=stops.peek&&stops.peek<height);
    assert.ok(height-stops.peek>=112);
  }
  const stops=sheetStops(844,47,34);
  assert.equal(releaseSheet(stops.expanded+20,0.8,stops),stops.preview);
  assert.equal(releaseSheet(stops.preview-20,-0.8,stops),stops.expanded);
  assert.equal(releaseSheet(stops.peek-20,1,stops),stops.peek);
  assert.equal(releaseSheet(stops.preview+10,0,stops),stops.preview);
});
test('destinos recentes usam só viagens do passageiro e não repetem o mesmo ponto',()=>{
  const destination={label:'Paulista',lat:-23.5614,lng:-46.6559};
  const rides=[{passengerId:'other',destination:{label:'Privado',lat:1,lng:1}},{passengerId:'p',destination},{passengerId:'p',destination:{...destination,label:'Mesmo ponto'}},{passengerId:'p',destination:{label:'Sé',lat:-23.5505,lng:-46.6333}}];
  assert.deepEqual(recentRideDestinations(rides,'p').map(place=>place.label),['Paulista','Sé']);
  assert.deepEqual(recentRideDestinations(rides,'missing'),[]);
});
test('mapa reenquadra o percurso após redimensionar e descarta o traçado anterior ao editar',async()=>{
  let map;const lines=[];
  class Bounds {points=[];extend(point){this.points.push(point);}}
  class Map {fits=[];constructor(){map=this;}fitBounds(bounds,padding){this.fits.push({points:bounds.points,padding});}setZoom(){}setCenter(){}}
  class Polyline {constructor(options){this.options=options;lines.push(this);}setMap(value){this.removed=value===null;}}
  const window={innerHeight:900};
  const script=createMapHtml({apiKey:'public-test'}).match(/<script>([\s\S]*?)<\/script>/)[1];
  runInNewContext(script,{window,google:{maps:{LatLngBounds:Bounds,importLibrary:async name=>name==='maps'?{Map,Polyline}:{AdvancedMarkerElement:class {constructor(options){Object.assign(this,options);}}}}},document:{getElementById:()=>({}),createElement:()=>({}),head:{append(){}}},URL,URLSearchParams,Map:globalThis.Map,Set,JSON});
  await window.initMobileMap();
  const origin={id:'a',type:'origin',label:'A',lat:-23.55,lng:-46.63},destination={id:'b',type:'destination',label:'B',lat:-23.56,lng:-46.65};
  window.updateMapPoints([origin,destination]);
  window.updateMapRoute([{lat:-23.55,lng:-46.63},{lat:-23.555,lng:-46.64},{lat:-23.56,lng:-46.65}]);
  window.updateMapPadding(300);
  assert.equal(map.fits.at(-1).points.length,3);assert.equal(map.fits.at(-1).padding.bottom,300);
  window.updateMapPoints([{...origin,lat:-23.57},destination]);window.updateMapRoute([]);
  assert.equal(lines[0].removed,true);assert.equal(map.fits.at(-1).points.length,2);assert.equal(map.fits.at(-1).points[0].lat,-23.57);
});
