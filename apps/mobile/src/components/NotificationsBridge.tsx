import { useEffect, useRef } from 'react';
import {Pressable,Text} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { nativeNotifications, notificationProjectId, registerDevice } from '../lib/notifications';
import { useSession } from '../lib/session';
import { isRideNotification } from '../../../../packages/client/ride-alerts.mjs';

export function NotificationsBridge() {
  const {state,refresh,request,foreground,rideAlert,dismissRideAlert}=useSession();
  const insets=useSafeAreaInsets();
  const driverId=state?.user.role==='driver'&&state.user.approved ? state.user.id : null;
  const current = useRef({driverId,refresh});
  useEffect(()=>{current.current={driverId,refresh};},[driverId,refresh]);
  useEffect(()=>{
    if(!nativeNotifications) return;
    Notifications.setNotificationHandler({handleNotification:async()=>({
      shouldShowBanner:false,shouldShowList:false,shouldPlaySound:false,shouldSetBadge:false,
    })});
    const received=Notifications.addNotificationReceivedListener(notification=>{
      if(isRideNotification(notification.request.content.data)) void current.current.refresh();
    });
    let alive=true;
    async function tapped(response:Notifications.NotificationResponse | null) {
      if(!alive||!response||!isRideNotification(response.notification.request.content.data)) return;
      await Notifications.clearLastNotificationResponseAsync();
      if(!alive) return;
      router.replace('/'); // Nunca aceita uma corrida usando apenas o conteúdo da notificação.
      void current.current.refresh();
    }
    const responses=Notifications.addNotificationResponseReceivedListener(response=>{void tapped(response).catch(()=>{});});
    void Notifications.getLastNotificationResponseAsync().then(tapped).catch(()=>{});
    return ()=>{alive=false;received.remove();responses.remove();Notifications.setNotificationHandler(null);};
  },[]);
  useEffect(()=>{
    if(!nativeNotifications||!notificationProjectId||!foreground||!driverId) return;
    let alive=true;
    const isCurrent=()=>alive&&current.current.driverId===driverId;
    // Renova registros já autorizados sem abrir solicitação de permissão ao entrar.
    void registerDevice(request,driverId,false,isCurrent).catch(()=>{});
    const tokenListener=Notifications.addPushTokenListener(()=>{void registerDevice(request,driverId,false,isCurrent).catch(()=>{});});
    return ()=>{alive=false;tokenListener.remove();};
  },[driverId,foreground,request]);
  const visible=foreground&&state?.user.role==='driver'&&state.user.approved&&state.user.online&&rideAlert&&state.rides.some(ride=>ride.id===rideAlert.id&&ride.status==='SEARCHING');
  if(!visible) return null;
  return <Pressable accessibilityRole="button" onPress={()=>{dismissRideAlert();router.replace('/');}}
    style={{position:'absolute',top:insets.top+8,left:16,right:16,zIndex:100,elevation:16,backgroundColor:'#22734f',borderRadius:12,padding:18}}>
    <Text style={{color:'white',fontWeight:'700',fontSize:16}}>Nova corrida próxima disponível</Text>
    <Text style={{color:'white',fontSize:13,marginTop:4}}>Toque para consultar as chamadas.</Text>
  </Pressable>;
}
