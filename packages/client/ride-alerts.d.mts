export function createOfferTracker(): {update<T extends {id:string;status:string;driverId?:string|null}>(state:{user:{id:string;role:string;approved?:boolean;online?:boolean};rides:T[]} | null):T[]};
export function isRideNotification(data: unknown): boolean;
