// Autossuficiente para também ser incluída no HTML isolado do mapa mobile.
export function createMarkerAnimator({requestFrame=globalThis.requestAnimationFrame,cancelFrame=globalThis.cancelAnimationFrame,now=()=>performance.now()}={}) {
  const running=new Map();
  function cancel(marker) {const id=running.get(marker);if(id!==undefined)cancelFrame(id);running.delete(marker);}
  function move(marker,target,animate=true) {
    cancel(marker);
    const p=marker.position;
    const from=p?{lat:typeof p.lat==='function'?p.lat():p.lat,lng:typeof p.lng==='function'?p.lng():p.lng}:null;
    if(!animate||!from||!Number.isFinite(from.lat)||!Number.isFinite(from.lng)||Math.abs(target.lat-from.lat)+Math.abs(target.lng-from.lng)>0.03) {marker.position=target;return;}
    const started=now();
    const deltaLng=((target.lng-from.lng+540)%360)-180;
    function tick() {
      const progress=Math.min(1,Math.max(0,(now()-started)/900));
      const t=progress*(2-progress);
      marker.position={lat:from.lat+(target.lat-from.lat)*t,lng:((from.lng+deltaLng*t+540)%360)-180};
      if(progress<1) running.set(marker,requestFrame(tick));else running.delete(marker);
    }
    running.set(marker,requestFrame(tick));
  }
  return {move,cancel,stop(){for(const marker of running.keys())cancel(marker);}};
}
