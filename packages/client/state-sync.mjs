/** Eventos privados invalidam o estado; somente o RPC autorizado fornece os dados. */
export function createStateSync({client,userId,load,onState,onError=()=>{},onStatus=()=>{},fallbackMs=5000,liveMs=30000,debounceMs=80}) {
  let stopped=false,loading=false,queued=false,channel,timer,eventTimer;
  let live=false;
  function interval(ms) { clearInterval(timer); timer=setInterval(refresh,ms); }
  async function refresh() {
    if(stopped) return;
    if(loading) { queued=true; return; }
    loading=true;
    try { const value=await load(); if(!stopped) onState(value); }
    catch(error) { if(!stopped) onError(error); }
    finally {
      loading=false;
      if(queued&&!stopped) { queued=false; void refresh(); }
    }
  }
  function changed() {
    if(stopped||eventTimer) return;
    eventTimer=setTimeout(()=>{eventTimer=null;void refresh();},debounceMs);
  }
  interval(client?fallbackMs:2000);
  void refresh();
  if(client&&userId) {
    onStatus('connecting');
    Promise.resolve().then(()=>client.realtime.setAuth()).then(()=>{
      if(stopped) return;
      channel=client.channel(`mobilidade:user:${userId}`,{config:{private:true}})
        .on('broadcast',{event:'state_changed'},changed)
        .subscribe(status=>{
          if(stopped) return;
          live=status==='SUBSCRIBED';
          onStatus(live?'live':'reconnecting');
          interval(live?liveMs:fallbackMs);
          if(live) void refresh(); // Recupera eventos perdidos antes do subscribe/reconnect.
        });
    }).catch(()=>{if(!stopped) onStatus('reconnecting');});
  } else onStatus('polling');
  return {
    refresh,
    stop() {
      stopped=true; clearInterval(timer); clearTimeout(eventTimer);
      if(channel) void Promise.resolve(client.removeChannel(channel)).catch(()=>{});
    },
  };
}
