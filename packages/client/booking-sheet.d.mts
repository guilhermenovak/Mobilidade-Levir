export type SheetStops={expanded:number;preview:number;peek:number};
export function sheetStops(height:number,top?:number,bottom?:number):SheetStops;
export function releaseSheet(position:number,velocity:number,stops:SheetStops):number;
export function recentRideDestinations<T extends {label:string;lat:number;lng:number}>(rides:{passengerId:string;destination:T}[],userId:string):T[];
