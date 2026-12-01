import {useCallback,useEffect,useState} from 'react';
import {createDocumentClient,documentLimit,documentStatuses} from '../../../packages/client/documents.mjs';
import {supabase,backend} from './auth';

export function DriverDocuments({driver,admin=false,onApprove,close}) {
  const [docs,setDocs]=useState([]),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[ready,setReady]=useState(false);
  const [message,setMessage]=useState(''),[files,setFiles]=useState({}),[reasons,setReasons]=useState({}),[preview,setPreview]=useState(null);
  const load=useCallback(async()=>{
    if(!supabase) {setLoading(false);return;}
    setLoading(true);setPreview(null);
    try {setDocs(await createDocumentClient(supabase).list(driver.id));setReady(true);}
    catch(error) {setMessage(error.message);setReady(false);}
    finally {setLoading(false);}
  },[driver.id]);
  useEffect(()=>{void load();},[load]);
  async function run(action,success) {
    setBusy(true);setMessage('');
    try {await action();setMessage(success);}
    catch(error) {setMessage(error.message);}
    finally {await load();setBusy(false);}
  }
  async function open(doc) {
    setBusy(true);setMessage('');
    try {setPreview({url:await createDocumentClient(supabase).url(doc.objectPath),label:doc.kind});}
    catch(error) {setMessage(error.message);}
    finally {setBusy(false);}
  }
  const current=docs.filter(doc=>doc.isCurrent);
  return <section className="card document-panel" aria-label="Documentos do motorista">
    <div className="section-heading"><div><h2>Documentos · {driver.name}</h2><p>CNH completa e CRLV · PDF, JPG ou PNG · até 5 MB por arquivo</p></div>{close&&<button className="secondary" onClick={close}>Fechar documentos</button>}</div>
    {backend!=='supabase'?<p>Documentos disponíveis no ambiente Supabase.</p>:<>
      {!admin&&<p>Envie a CNH com frente e verso no mesmo arquivo e o CRLV. Um novo envio coloca o cadastro em análise e deixa você offline até nova liberação. Finalize qualquer corrida antes de enviar.</p>}
      {admin&&<p>Confira a identificação, a legibilidade e a validade de cada documento antes de aprovar. Aprovar os arquivos não libera o motorista automaticamente.</p>}
      <p>Arquivos privados, acessíveis somente ao motorista e à administração.</p>
      <button className="secondary" disabled={busy||loading} onClick={()=>void load()}>Atualizar documentos</button>
      {loading&&<p role="status">Carregando documentos…</p>}
      <div className="document-grid">{['CNH','CRLV'].map(kind=>{
        const doc=current.find(item=>item.kind===kind),staged=docs.find(item=>item.kind===kind&&item.status==='UPLOADING');
        return <article className="document-item" key={kind}>
          <h3>{kind}</h3><p><strong>{doc?documentStatuses[doc.status]:'Não enviado'}</strong></p>
          {doc&&<><small>Enviado em {new Date(doc.submittedAt).toLocaleString('pt-BR')}</small>{doc.reviewedAt&&<small>Analisado em {new Date(doc.reviewedAt).toLocaleString('pt-BR')}</small>}{doc.reason&&<p>Motivo da recusa: {doc.reason}</p>}<button className="secondary" disabled={busy} onClick={()=>void open(doc)}>Visualizar {kind}</button></>}
          {admin&&doc?.status==='PENDING'&&<div className="document-review">
            <button disabled={busy} onClick={()=>void run(()=>createDocumentClient(supabase).review(doc.id,'APPROVED'),'Documento aprovado.')}>Aprovar documento</button>
            <label>Motivo da recusa<textarea maxLength={500} value={reasons[doc.id]||''} onChange={event=>setReasons({...reasons,[doc.id]:event.target.value})}/></label>
            <button className="secondary" disabled={busy||(reasons[doc.id]||'').trim().length<3} onClick={()=>void run(()=>createDocumentClient(supabase).review(doc.id,'REJECTED',reasons[doc.id]),'Documento recusado. O motorista poderá reenviar.')}>Recusar documento</button>
          </div>}
          {!admin&&(staged?<div className="document-review"><p>Envio incompleto.</p><button disabled={busy} onClick={()=>void run(()=>createDocumentClient(supabase).submit(staged.id),'Documento enviado para análise.')}>Concluir envio</button><button className="secondary" disabled={busy} onClick={()=>void run(()=>createDocumentClient(supabase).cancel(staged),'Envio incompleto cancelado.')}>Cancelar envio incompleto</button></div>:<div className="document-review">
            <label>Selecionar {kind}<input key={`${kind}-${doc?.id||'new'}`} type="file" accept="application/pdf,image/jpeg,image/png" disabled={busy||!ready} onChange={event=>{setMessage('');const file=event.target.files?.[0];if(file&&file.size>documentLimit){setMessage('O arquivo deve ter no máximo 5 MB.');event.target.value='';setFiles({...files,[kind]:null});}else setFiles({...files,[kind]:file});}}/></label>
            <button disabled={busy||!ready||!files[kind]} onClick={()=>void run(async()=>{await createDocumentClient(supabase).upload(kind,await files[kind].arrayBuffer(),driver.id);setFiles(previous=>({...previous,[kind]:null}));},'Documento enviado. Aguarde análise e liberação do cadastro.')}>{doc?'Reenviar':'Enviar'} {kind}</button>
          </div>)}
        </article>;
      })}</div>
      {preview&&<p><a href={preview.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Abrir {preview.label} em outra aba (link válido por 2 minutos)</a></p>}
      {admin&&onApprove&&<button disabled={busy||!ready||driver.approved||current.filter(doc=>doc.status==='APPROVED').length!==2} onClick={()=>void run(onApprove,'Motorista liberado.')}>Liberar motorista com documentos aprovados</button>}
      <details><summary>Histórico de envios</summary>{docs.filter(doc=>!doc.isCurrent&&doc.status!=='UPLOADING').map(doc=><p key={doc.id}>{doc.kind} · {documentStatuses[doc.status]} · {new Date(doc.createdAt).toLocaleString('pt-BR')} {doc.reason&&`· ${doc.reason}`} <button className="secondary" disabled={busy} onClick={()=>void open(doc)}>Visualizar versão anterior</button></p>)}</details>
    </>}
    {!!message&&<p role="status" className="document-message">{message}</p>}
  </section>;
}
