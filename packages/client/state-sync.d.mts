export type SyncStatus = 'connecting' | 'live' | 'reconnecting' | 'polling';
export function createStateSync<T>(options: {
  client?: any; userId?: string; load:()=>Promise<T>; onState:(state:T)=>void;
  onError?:(error:any)=>void; onStatus?:(status:SyncStatus)=>void;
  fallbackMs?:number; liveMs?:number; debounceMs?:number;
}): {refresh:()=>Promise<void>;stop:()=>void};
