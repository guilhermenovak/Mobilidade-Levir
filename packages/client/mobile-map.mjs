import { validPoint } from "./geo.mjs";
export function mapPoints({ drivers = [], origin, destination }) {
  const list = [];
  const add = (id, type, point, label) => {
    if (validPoint(point))
      list.push({
        id,
        type,
        lat: point.lat,
        lng: point.lng,
        label: String(label || "").slice(0, 160),
      });
  };
  add("origin", "origin", origin, origin?.label);
  add("destination", "destination", destination, destination?.label);
  for (const driver of drivers)
    add(`driver-${driver.id}`, "driver", driver, driver.name || "Motorista");
  return list;
}
export function serializeScript(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
export function parseMapMessage(raw) {
  if (typeof raw !== "string" || raw.length > 2048) return null;
  try {
    const message = JSON.parse(raw);
    if (message.type === "ready") return { type: "ready" };
    if (message.type === "error")
      return {
        type: "error",
        message:
          typeof message.message === "string"
            ? message.message.slice(0, 240)
            : "Mapa indisponível.",
      };
  } catch {}
  return null;
}
export function createMapHtml({ apiKey, mapId = "DEMO_MAP_ID" }) {
  const config = serializeScript({ apiKey, mapId });
  return `<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><meta charset="utf-8"><style>html,body,#map{width:100%;height:100%;margin:0;background:#edf2e8}.pin{display:grid;place-items:center;width:28px;height:28px;border:3px solid white;border-radius:50%;background:#22734f;color:white;font:bold 12px sans-serif;box-shadow:0 2px 7px #0003}.destination{background:#b5d592;color:#263c32}.driver{background:#263c32}</style></head><body><div id="map"></div><script>
const config=${config};let map,Marker,Polyline,routeLine,markers=new Map(),motion=new Map(),frame='',latestPoints=[],latestPath=[],mapPadding=30;
function fitJourney(){if(!map)return;const points=latestPath.length>1?latestPath:latestPoints;if(!points.length)return;const bounds=new google.maps.LatLngBounds();points.forEach(p=>bounds.extend({lat:p.lat,lng:p.lng}));map.fitBounds(bounds,mapPadding);if(points.length===1)map.setZoom(15);}
window.updateMapPadding=function(bottom){mapPadding=bottom>0?{top:100,left:32,right:32,bottom:Math.min(Math.max(32,bottom),Math.max(32,window.innerHeight-180))}:30;fitJourney();};
function moveDriver(marker,point){const previous=motion.get(marker);if(previous!==undefined)cancelAnimationFrame(previous);const p=marker.position;const from=p?{lat:typeof p.lat==='function'?p.lat():p.lat,lng:typeof p.lng==='function'?p.lng():p.lng}:null;if(!from||!Number.isFinite(from.lat)||!Number.isFinite(from.lng)||Math.abs(point.lat-from.lat)+Math.abs(point.lng-from.lng)>0.03){marker.position={lat:point.lat,lng:point.lng};motion.delete(marker);return;}const start=performance.now();function tick(){const progress=Math.min(1,Math.max(0,(performance.now()-start)/900)),t=progress*(2-progress);marker.position={lat:from.lat+(point.lat-from.lat)*t,lng:from.lng+(point.lng-from.lng)*t};if(progress<1)motion.set(marker,requestAnimationFrame(tick));else motion.delete(marker);}motion.set(marker,requestAnimationFrame(tick));}
function send(type,message){window.ReactNativeWebView?.postMessage(JSON.stringify({type,message}));}
window.gm_authFailure=()=>send('error','O Google não autorizou o mapa. Verifique a chave e a disponibilidade da cota de testes.');
window.updateMapPoints=function(points){
if(!map||!Array.isArray(points))return;
const valid=points.filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180);
const ids=new Set(valid.map(p=>p.id));for(const[id,m]of markers)if(!ids.has(id)){const animation=motion.get(m);if(animation!==undefined)cancelAnimationFrame(animation);motion.delete(m);m.map=null;markers.delete(id);}
for(const p of valid){let marker=markers.get(p.id);if(!marker){const pin=document.createElement('div');pin.className='pin '+p.type;pin.textContent=p.type==='origin'?'A':p.type==='destination'?'B':'M';marker=new Marker({map,position:{lat:p.lat,lng:p.lng},title:p.label,content:pin});markers.set(p.id,marker);}else{if(p.type==='driver')moveDriver(marker,p);else marker.position={lat:p.lat,lng:p.lng};marker.title=p.label;}}
latestPoints=valid;const next=JSON.stringify(valid.map(p=>p.type==='driver'?p.id:[p.id,p.lat,p.lng]));if(valid.length&&next!==frame){frame=next;fitJourney();}
};
window.updateMapRoute=function(points){if(!map)return;routeLine?.setMap(null);routeLine=null;latestPath=[];if(!Array.isArray(points)||points.length<2||points.length>10000){fitJourney();return;}const path=points.filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180);if(path.length!==points.length){fitJourney();return;}latestPath=path;routeLine=new Polyline({map,path,strokeColor:'#22734f',strokeWeight:5,strokeOpacity:0.9,clickable:false});fitJourney();};
window.initMobileMap=async()=>{try{const maps=await google.maps.importLibrary('maps');Polyline=maps.Polyline;Marker=(await google.maps.importLibrary('marker')).AdvancedMarkerElement;map=new maps.Map(document.getElementById('map'),{center:{lat:-23.5505,lng:-46.6333},zoom:12,mapId:config.mapId,mapTypeControl:false,streetViewControl:false,fullscreenControl:false,gestureHandling:'greedy'});send('ready');}catch{send('error','Não foi possível carregar o mapa. Verifique sua conexão.');}};
const script=document.createElement('script');const url=new URL('https://maps.googleapis.com/maps/api/js');url.search=new URLSearchParams({key:config.apiKey,v:'weekly',loading:'async',callback:'initMobileMap',language:'pt-BR',region:'BR'});script.src=url;script.async=true;script.onerror=()=>send('error','Não foi possível baixar o mapa. Verifique sua conexão.');document.head.append(script);
</script></body></html>`;
}
