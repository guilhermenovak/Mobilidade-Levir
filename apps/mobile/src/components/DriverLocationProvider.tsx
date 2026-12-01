import {createContext,useCallback,useContext,useEffect,useState} from 'react';
import type {ReactNode} from 'react';
import {Alert,Linking,Text,View} from 'react-native';
import {useSession} from '../lib/session';
import {startBackgroundLocation,stopBackgroundLocation,backgroundLocationStatus} from '../lib/background-location';
import {Button,styles} from './ui';

const Context=createContext({enabled:false,busy:false,message:'',enable:async()=>{},disable:async()=>{}});
export const useDriverLocation=()=>useContext(Context);
export function DriverLocationProvider({children}:{children:ReactNode}) {
  const {state,foreground}=useSession();
  const userId=state?.user.id;
  const eligible=state?.user.role==='driver'&&!!state.user.approved&&!!state.user.online;
  const [enabled,setEnabled]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  useEffect(()=>{
    if(!state||!foreground||(busy&&eligible)) return;
    let alive=true;
    async function reconcile() {
      if(!eligible) {await stopBackgroundLocation();if(alive)setEnabled(false);return;}
      const status=await backgroundLocationStatus(userId!);
      if(alive) {setEnabled(status.enabled);setMessage(status.message);}
    }
    void reconcile().catch(()=>{if(alive){setEnabled(false);setMessage('Confira as permissões de localização e tente ativar novamente.');}});
    return ()=>{alive=false;};
  },[userId,eligible,foreground,state,busy]);
  const enable=useCallback(async()=>{
    if(!userId||!eligible) return;
    setBusy(true);setMessage('');
    try {setEnabled(await startBackgroundLocation(userId));}
    catch(error) {setMessage((error as Error).message);}
    finally {setBusy(false);}
  },[userId,eligible]);
  const disable=useCallback(async()=>{
    setBusy(true);
    try {await stopBackgroundLocation();setEnabled(false);setMessage('GPS em segundo plano desativado.');}
    catch {setMessage('Não foi possível encerrar o GPS. Tente novamente ou retire a permissão nos ajustes.');}
    finally {setBusy(false);}
  },[]);
  return <Context.Provider value={{enabled,busy,message,enable,disable}}>{children}</Context.Provider>;
}
export function BackgroundLocationSettings() {
  const {state}=useSession();
  const {enabled,busy,message,enable,disable}=useDriverLocation();
  return <View style={styles.card}>
    <Text style={styles.h2}>GPS em segundo plano</Text>
    <Text style={styles.muted}>{enabled?'Ativo: sua localização continua sendo enviada com a tela bloqueada ou o aplicativo minimizado.':'Compartilhe sua localização enquanto estiver online, mesmo com a tela bloqueada, para receber chamadas próximas e acompanhar a viagem.'}</Text>
    <Text style={styles.muted}>Ao ficar offline ou sair da conta, o rastreamento para. Encerrar o app à força pode interromper o GPS.</Text>
    <Button secondary disabled={busy||!state?.user.online||!state.user.approved} title={busy?'Aguarde…':enabled?'Desativar GPS em segundo plano':'Ativar GPS em segundo plano'} onPress={()=>{
      if(enabled) {void disable();return;}
      Alert.alert('Compartilhar localização em segundo plano','O Mobilidade Motorista enviará sua localização ao sistema enquanto você estiver online, inclusive com o app minimizado ou a tela bloqueada. Ela será usada para chamadas próximas e compartilhada com o passageiro da sua corrida. Nos ajustes, escolha “Sempre” ou “Permitir o tempo todo”. Você pode parar ficando offline ou desativando este recurso.',[
        {text:'Agora não',style:'cancel'},
        {text:'Continuar',onPress:()=>void enable()},
      ]);
    }}/>
    {!!message&&<><Text accessibilityRole="alert" style={styles.muted}>{message}</Text><Button secondary title="Abrir ajustes do aplicativo" onPress={()=>void Linking.openSettings().catch(()=>{})}/></>}
  </View>;
}
