import {useEffect,useState} from 'react';
import {Text,View} from 'react-native';
import {useSession} from '../lib/session';
import {registerDevice,disableDevice,deviceNotificationsEnabled,nativeNotifications,notificationProjectId} from '../lib/notifications';
import {Button,styles} from './ui';

export function PushSettings() {
  const {state,request,foreground}=useSession();
  const userId=state?.user.id;
  const approved=!!state?.user.approved;
  const [enabled,setEnabled]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  useEffect(()=>{
    let alive=true;
    if(userId&&foreground) void deviceNotificationsEnabled(userId).then(value=>{if(alive)setEnabled(value);});
    return ()=>{alive=false;};
  },[userId,foreground]);
  async function toggle() {
    if(!userId) return;
    setBusy(true);setMessage('');
    try {
      if(enabled) {await disableDevice(request,userId);setEnabled(false);setMessage('Avisos desativados neste aparelho.');}
      else {const registered=await registerDevice(request,userId,true);setEnabled(registered);if(registered)setMessage('Avisos ativados neste aparelho, inclusive com o aplicativo fechado.');}
    } catch(error) {setMessage((error as Error).message);}
    finally {setBusy(false);}
  }
  if(state?.user.role!=='driver') return null;
  return <View style={styles.card}>
    <Text style={styles.h2}>Avisos de novas corridas</Text>
    <Text style={styles.muted}>Receba uma notificação quando estiver disponível e houver uma chamada próxima. Com o app fechado, usamos sua última posição informada.</Text>
    {(!nativeNotifications||!notificationProjectId) && <Text style={styles.muted}>Os avisos com app fechado ainda aguardam ativação nesta versão.</Text>}
    <Button secondary title={busy?'Aguarde…':enabled?'Desativar avisos neste aparelho':'Ativar avisos neste aparelho'} disabled={busy||!approved} onPress={()=>void toggle()}/>
    {!!message&&<Text accessibilityRole="alert" style={styles.muted}>{message}</Text>}
  </View>;
}
