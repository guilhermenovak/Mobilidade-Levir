import {AndroidImportance,setNotificationChannelAsync,getPermissionsAsync,requestPermissionsAsync,getExpoPushTokenAsync} from 'expo-notifications';
import * as Device from 'expo-device';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

type Request = <T = unknown>(path:string,method?:string,body?:unknown)=>Promise<T>;
const storageKey='mobilidade-push-device';
const optOutKey='mobilidade-push-opt-out';
export const nativeNotifications = Platform.OS !== 'web' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
export const notificationProjectId = Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId || process.env.EXPO_PUBLIC_EAS_PROJECT_ID;

export async function registerDevice(request:Request,userId:string,askPermission:boolean,isCurrent=()=>true) {
  if(!nativeNotifications||!Device.isDevice) throw new Error('Os avisos com app fechado exigem a versão instalada em um aparelho físico.');
  if(!notificationProjectId) throw new Error('Os avisos com app fechado ainda aguardam ativação nesta versão.');
  if(!askPermission && await SecureStore.getItemAsync(`${optOutKey}.${userId}`)==='1') return false;
  const status=await request<{pushConfigured:boolean}>('/realtime/status');
  if(!status.pushConfigured) throw new Error('Os avisos com app fechado ainda aguardam ativação.');
  if(Platform.OS==='android') await setNotificationChannelAsync('mobilidade-corridas',{
    name:'Novas corridas',importance:AndroidImportance.HIGH,vibrationPattern:[0,250,200,250],lightColor:'#22734f',sound:'default',
  });
  let permission=await getPermissionsAsync();
  if(!permission.granted&&askPermission) permission=await requestPermissionsAsync();
  if(!permission.granted) {
    if(askPermission) throw new Error('Permita as notificações nos ajustes do aparelho para receber novas corridas.');
    return false;
  }
  const token=(await getExpoPushTokenAsync({projectId:notificationProjectId})).data;
  if(!isCurrent()) return false;
  await request('/push/device','POST',{token,projectId:notificationProjectId,platform:Platform.OS});
  if(!isCurrent()) return false;
  await SecureStore.setItemAsync(storageKey,JSON.stringify({token,userId}));
  if(askPermission) await SecureStore.deleteItemAsync(`${optOutKey}.${userId}`);
  return true;
}
export async function disableDevice(request:Request,userId:string) {
  await unregisterDevice(request,userId);
  await SecureStore.setItemAsync(`${optOutKey}.${userId}`,'1');
}
export async function deviceNotificationsEnabled(userId:string) {
  if(!nativeNotifications || !notificationProjectId) return false;
  try {
    const saved=JSON.parse(await SecureStore.getItemAsync(storageKey)||'null');
    return saved?.userId===userId && (await getPermissionsAsync()).granted;
  } catch {return false;}
}
export async function unregisterDevice(request:Request,userId:string) {
  const saved=await SecureStore.getItemAsync(storageKey);
  if(!saved) return;
  let device;
  try {device=JSON.parse(saved);} catch {return;}
  if(device.userId!==userId) return;
  await request('/push/device','DELETE',{token:device.token});
  await SecureStore.deleteItemAsync(storageKey);
}
