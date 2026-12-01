export type TrackingOwner={userId:string;lastTimestamp:number};
export type TrackingPoint={lat:number;lng:number;accuracy:number|null;timestamp:number};
export function createBackgroundTracker(deps:{
  readOwner:()=>Promise<TrackingOwner|null>;writeOwner:(owner:TrackingOwner|null)=>Promise<void>;
  sessionUser:()=>Promise<string|null>;loadActor:()=>Promise<{id:string;role:string;approved?:boolean;online?:boolean}|null>;
  send:(point:{lat:number;lng:number})=>Promise<unknown>;startNative:()=>Promise<void>;stopNative:()=>Promise<void>;now?:()=>number;
}):{start:(userId:string)=>Promise<boolean>;stop:()=>Promise<void>;publish:(locations:TrackingPoint[])=>Promise<boolean>};
