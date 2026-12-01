import {validPoint} from './geo.mjs';
/** Coalesce leituras e mantém somente uma atualização em trânsito. */
export function createLocationPublisher({send,onError=()=>{},onSuccess=()=>{},minInterval=5000,now=()=>Date.now()}) {
  let stopped=false,inFlight=false,latest,timer,lastSent=-Infinity;
  function schedule() {
    if(stopped||inFlight||timer||!latest) return;
    timer=setTimeout(()=>{timer=null;void flush();},Math.max(0,minInterval-(now()-lastSent)));
  }
  async function flush() {
    if(stopped||!latest) return;
    const point=latest;latest=null;inFlight=true;lastSent=now();
    try {await send({lat:point.lat,lng:point.lng});if(!stopped)onSuccess();}
    catch(error){if(!stopped)onError(error);}
    finally{inFlight=false;schedule();}
  }
  return {
    push(point) {
      if(stopped||!validPoint(point)||(Number.isFinite(point.accuracy)&&point.accuracy>100)) return false;
      latest=point;schedule();return true;
    },
    stop(){stopped=true;latest=null;clearTimeout(timer);},
  };
}
