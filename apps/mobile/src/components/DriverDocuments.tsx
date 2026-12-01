import {useCallback,useState} from 'react';
import {Alert,Linking,Text,View} from 'react-native';
import {useFocusEffect} from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import {File} from 'expo-file-system';
import {createDocumentClient,documentLimit,documentStatuses} from '../../../../packages/client/documents.mjs';
import type {DriverDocument} from '../../../../packages/client/documents.mjs';
import {supabase,isSupabase} from '../lib/supabase';
import {useSession} from '../lib/session';
import {stopBackgroundLocation} from '../lib/background-location';
import {Button,styles} from './ui';

export function DriverDocuments() {
  const {state,refresh}=useSession();
  const [docs,setDocs]=useState<DriverDocument[]>([]);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [loading,setLoading]=useState(true);
  const [ready,setReady]=useState(false);
  const driverId=state?.user.role==='driver'?state.user.id:null;
  const load=useCallback(async()=>{
    if(!supabase||!driverId) return;
    setLoading(true);
    try {setDocs(await createDocumentClient(supabase).list());setReady(true);}
    catch(error) {setMessage((error as Error).message);setReady(false);}
    finally {setLoading(false);}
  },[driverId]);
  useFocusEffect(useCallback(()=>{void load();},[load]));
  if(!driverId) return null;
  async function execute(action:()=>Promise<unknown>,success:string) {
    setBusy(true);setMessage('');
    try {await action();setMessage(success);await refresh();}
    catch(error) {setMessage((error as Error).message);}
    finally {await load();setBusy(false);}
  }
  async function upload(kind:'CNH'|'CRLV') {
    setBusy(true);setMessage('');
    let cached:File|undefined;
    try {
      const result=await DocumentPicker.getDocumentAsync({type:['application/pdf','image/jpeg','image/png'],copyToCacheDirectory:true,multiple:false});
      if(result.canceled) return;
      const asset=result.assets[0];cached=new File(asset.uri);
      if((asset.size??cached.size)>documentLimit) throw new Error('O arquivo deve ter no máximo 5 MB.');
      const bytes=await cached.arrayBuffer();
      await createDocumentClient(supabase!).upload(kind,bytes,driverId!);
      await stopBackgroundLocation();
      await refresh();setMessage('Documento enviado. Aguarde a análise e a liberação do administrador.');
    } catch(error) {setMessage((error as Error).message);}
    finally {try {if(cached?.exists)cached.delete();} catch {} await load();setBusy(false);}
  }
  return <View style={styles.card}>
    <Text style={styles.h2}>Seus documentos</Text>
    <Text style={styles.muted}>Envie a CNH completa (frente e verso no mesmo PDF ou imagem) e o CRLV. PDF, JPG ou PNG de até 5 MB. Os arquivos são privados, acessíveis a você e à administração.</Text>
    <Text style={styles.muted}>Um novo envio coloca seu cadastro em análise e deixa você offline até a liberação. Finalize a corrida antes de enviar.</Text>
    {!isSupabase?<Text style={styles.muted}>Documentos disponíveis no ambiente Supabase.</Text>:<>
      {loading&&<Text style={styles.muted}>Carregando documentos…</Text>}
      {(['CNH','CRLV'] as const).map(kind=>{
        const current=docs.find(doc=>doc.kind===kind&&doc.isCurrent);
        const staged=docs.find(doc=>doc.kind===kind&&doc.status==='UPLOADING');
        return <View key={kind} style={{marginTop:18}}>
          <Text style={styles.h2}>{kind} · {current?documentStatuses[current.status]:'Não enviado'}</Text>
          {!!current?.reason&&<Text style={styles.error}>Motivo: {current.reason}</Text>}
          {current&&<Button secondary title={`Abrir ${kind}`} disabled={busy} onPress={()=>void execute(async()=>{const url=await createDocumentClient(supabase!).url(current.objectPath);await Linking.openURL(url);},'')}/>}
          {staged?<>
            <Text style={styles.muted}>Há um envio incompleto. Tente concluir ou cancele para selecionar outro arquivo.</Text>
            <Button secondary title="Concluir envio" disabled={busy} onPress={()=>void execute(async()=>{await createDocumentClient(supabase!).submit(staged.id);await stopBackgroundLocation();},'Documento enviado para análise.')}/>
            <Button secondary title="Cancelar envio incompleto" disabled={busy} onPress={()=>void execute(()=>createDocumentClient(supabase!).cancel(staged),'Envio incompleto cancelado.')}/>
          </>:<Button title={current?`Reenviar ${kind}`:`Enviar ${kind}`} disabled={busy||loading||!ready} onPress={()=>Alert.alert('Enviar documento','O arquivo será enviado à administração da Mobilidade para analisar seu cadastro. Um novo envio exige nova liberação para receber corridas.',[{text:'Cancelar',style:'cancel'},{text:'Selecionar arquivo',onPress:()=>void upload(kind)}])}/>}
        </View>;
      })}
      <Button secondary title="Atualizar documentos" disabled={busy||loading} onPress={()=>void load()}/>
    </>}
    {!!message&&<Text accessibilityRole="alert" style={styles.muted}>{message}</Text>}
  </View>;
}
