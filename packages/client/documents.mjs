import {camelize} from './transport.mjs';
export const documentLimit=5*1024*1024;
export const documentLabels={CNH:'CNH',CRLV:'CRLV'};
export const documentStatuses={UPLOADING:'Envio incompleto',PENDING:'Em análise',APPROVED:'Aprovado',REJECTED:'Recusado',CANCELLED:'Cancelado'};
export function inspectDocument(buffer) {
  if(!(buffer instanceof ArrayBuffer)||!buffer.byteLength||buffer.byteLength>documentLimit) throw new Error('Selecione um arquivo PDF, JPG ou PNG de até 5 MB.');
  const bytes=new Uint8Array(buffer);
  if([0x25,0x50,0x44,0x46,0x2d].every((value,index)=>bytes[index]===value)) return 'application/pdf';
  if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff) return 'image/jpeg';
  if([137,80,78,71,13,10,26,10].every((value,index)=>bytes[index]===value)) return 'image/png';
  throw new Error('Formato não reconhecido. Envie o PDF original ou uma imagem JPG/PNG.');
}
export function createDocumentClient(client) {
  const bucket=client.storage.from('driver-documents');
  async function rpc(name,args={}) {
    const {data,error}=await client.rpc(name,args);
    if(error) throw new Error(error.code==='PGRST202'||error.code==='42P01'?'Os documentos ainda aguardam ativação no Supabase.':error.message||'Não foi possível concluir a operação.');
    return camelize(data);
  }
  async function cancel(doc) {
    const {error}=await bucket.remove([doc.objectPath]);
    if(error) throw new Error('Não foi possível limpar o envio incompleto. Tente novamente.');
    return rpc('cancel_driver_document',{p_document_id:doc.id});
  }
  return {
    list:driverId=>rpc('list_driver_documents',{p_driver_id:driverId||null}),
    async upload(kind,buffer,expectedDriverId) {
      if(!Object.hasOwn(documentLabels,kind)) throw new Error('Tipo de documento inválido.');
      const mimeType=inspectDocument(buffer);
      if(expectedDriverId) {
        const {data,error}=await client.auth.getSession();
        if(error||data.session?.user.id!==expectedDriverId) throw new Error('Sua sessão mudou. Entre novamente antes de enviar o documento.');
      }
      const doc=await rpc('reserve_driver_document',{p_kind:kind,p_mime_type:mimeType,p_byte_size:buffer.byteLength});
      const {error}=await bucket.upload(doc.objectPath,buffer,{contentType:mimeType,upsert:false,cacheControl:'0'});
      if(error) {
        await cancel(doc).catch(()=>{});
        throw new Error('Não foi possível enviar o arquivo. Atualize a lista e tente novamente.');
      }
      // Keep the staged object on RPC/network failure; the UI can complete or cancel it.
      return rpc('submit_driver_document',{p_document_id:doc.id});
    },
    submit:documentId=>rpc('submit_driver_document',{p_document_id:documentId}),
    cancel,
    review:(documentId,status,reason='')=>rpc('review_driver_document',{p_document_id:documentId,p_status:status,p_reason:reason}),
    async url(path) {
      const {data,error}=await bucket.createSignedUrl(path,120);
      if(error) throw new Error('Não foi possível abrir o documento. Atualize a lista e tente novamente.');
      return data.signedUrl;
    },
  };
}
