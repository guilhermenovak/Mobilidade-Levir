export type DriverDocument={id:string;driverId:string;kind:'CNH'|'CRLV';objectPath:string;mimeType:string;byteSize:number;status:'UPLOADING'|'PENDING'|'APPROVED'|'REJECTED'|'CANCELLED';isCurrent:boolean;reason:string;reviewedBy:string|null;reviewedAt:string|null;createdAt:string;submittedAt:string|null};
export const documentLimit:number;
export const documentLabels:Record<'CNH'|'CRLV',string>;
export const documentStatuses:Record<DriverDocument['status'],string>;
export function inspectDocument(buffer:ArrayBuffer):string;
export function createDocumentClient(client:any):{
 list:(driverId?:string)=>Promise<DriverDocument[]>;upload:(kind:string,buffer:ArrayBuffer,expectedDriverId?:string)=>Promise<DriverDocument>;
 submit:(id:string)=>Promise<DriverDocument>;cancel:(doc:DriverDocument)=>Promise<unknown>;
 review:(id:string,status:string,reason?:string)=>Promise<DriverDocument>;url:(path:string)=>Promise<string>;
};
