import type {GeoPoint} from './geo.mjs';
export function createLocationPublisher(options:{send:(point:GeoPoint)=>Promise<unknown>;onError?:(error:any)=>void;onSuccess?:()=>void;minInterval?:number;now?:()=>number}):{push:(point:GeoPoint&{accuracy?:number|null})=>boolean;stop:()=>void};
