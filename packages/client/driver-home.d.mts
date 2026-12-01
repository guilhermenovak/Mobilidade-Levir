export function driverNextAction(status:string):{status:string;label:string}|null;
export function driverOverview<T extends {driverId:string|null;status:string}>(user:{id:string;approved?:boolean;online?:boolean},rides:T[],transactions:{netCents:number;driverId?:string}[]):{completed:number;active:T|null;balance:number;status:string};
export function canAcceptOffer(user:{role:string;approved?:boolean;online?:boolean},ride:{status:string;driverId:string|null},active:unknown):boolean;
