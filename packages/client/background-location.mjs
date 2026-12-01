import {validPoint} from './geo.mjs';

// No location history: keep only consent, account ownership and the last sent timestamp.
export function createBackgroundTracker({readOwner,writeOwner,sessionUser,loadActor,send,startNative,stopNative,now=()=>Date.now()}) {
  let queue=Promise.resolve(), generation=0;
  const serial=job=>{const result=queue.then(job);queue=result.catch(()=>{});return result;};
  async function clear() {try {await writeOwner(null);} finally {await stopNative();}}
  const authorized=(actor,id)=>actor?.id===id&&actor.role==='driver'&&actor.approved&&actor.online;
  return {
    start(userId) {
      const current=++generation;
      return serial(async()=>{
        if(await sessionUser()!==userId||!authorized(await loadActor(),userId)) throw new Error('Fique online com uma conta de motorista aprovada para ativar o GPS.');
        if(current!==generation) return false;
        await writeOwner({userId,lastTimestamp:0});
        try {
          await startNative();
          if(current!==generation) {await clear();return false;}
          return true;
        } catch(error) {await clear();throw error;}
      });
    },
    stop() {
      ++generation; // Immediately invalidates work waiting on network/permission operations.
      return serial(clear);
    },
    publish(locations) {
      const current=generation;
      return serial(async()=>{
        const owner=await readOwner();
        if(!owner) {await stopNative();return false;}
        const point=locations.filter(point=>validPoint(point)&&Number.isFinite(point.accuracy)&&point.accuracy>=0&&point.accuracy<=100
          &&Number.isFinite(point.timestamp)&&point.timestamp>=owner.lastTimestamp+10000&&point.timestamp>now()-120000&&point.timestamp<=now()+30000)
          .sort((a,b)=>b.timestamp-a.timestamp)[0];
        if(!point||current!==generation) return false;
        if(await sessionUser()!==owner.userId) {await clear();return false;}
        if(!authorized(await loadActor(),owner.userId)) {await clear();return false;}
        const currentUser=await sessionUser();
        if(current!==generation||currentUser!==owner.userId) return false;
        await send({lat:point.lat,lng:point.lng});
        if(current===generation) await writeOwner({...owner,lastTimestamp:point.timestamp});
        return true;
      });
    },
  };
}
