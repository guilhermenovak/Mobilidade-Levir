import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import {AppState,Platform} from 'react-native';
import Constants,{ExecutionEnvironment} from 'expo-constants';
import {createBackgroundTracker} from '../../../../packages/client/background-location.mjs';
import type {TrackingOwner} from '../../../../packages/client/background-location.mjs';
import {appRole} from './audience';
import {supabase,isSupabase} from './supabase';

const taskName='mobilidade-driver-location-v1';
const ownerKey='mobilidade-driver-background-location';
let problem='';
const supported=appRole==='driver'&&isSupabase&&Platform.OS!=='web'&&Constants.executionEnvironment!==ExecutionEnvironment.StoreClient;
async function readOwner():Promise<TrackingOwner|null> {
  const value=await SecureStore.getItemAsync(ownerKey);
  if(!value) return null;
  try {const owner=JSON.parse(value);return typeof owner.userId==='string'&&Number.isFinite(owner.lastTimestamp)?owner:null;} catch {return null;}
}
async function stopNative() {
  if(supported&&await Location.hasStartedLocationUpdatesAsync(taskName)) await Location.stopLocationUpdatesAsync(taskName);
}
const tracker=createBackgroundTracker({
  readOwner,
  writeOwner:async owner=>{if(owner)await SecureStore.setItemAsync(ownerKey,JSON.stringify(owner),{keychainAccessible:SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY});else await SecureStore.deleteItemAsync(ownerKey);},
  sessionUser:async()=>{
    const result=await supabase?.auth.getSession();
    if(result?.error) throw result.error;
    return result?.data.session?.user.id||null;
  },
  loadActor:async()=>{
    const {data:{session},error:authError}=await supabase!.auth.getSession();
    if(authError) throw authError;
    if(!session) return null;
    const {data,error}=await supabase!.from('users').select('id,role,approved,online').eq('id',session.user.id).abortSignal(AbortSignal.timeout(12000)).maybeSingle();
    if(error) throw error;
    return data;
  },
  send:async point=>{
    const {error}=await supabase!.rpc('update_driver_location',{p_lat:point.lat,p_lng:point.lng}).abortSignal(AbortSignal.timeout(12000));
    if(error) throw error;
  },
  startNative:async()=>{
    if(AppState.currentState!=='active') throw new Error('Volte ao aplicativo para ativar o GPS.');
    await Location.startLocationUpdatesAsync(taskName,{
      accuracy:Location.Accuracy.High,timeInterval:10000,distanceInterval:15,
      deferredUpdatesInterval:10000,deferredUpdatesDistance:15,
      activityType:Location.ActivityType.AutomotiveNavigation,pausesUpdatesAutomatically:false,
      showsBackgroundLocationIndicator:true,
      foregroundService:{notificationTitle:'Mobilidade Motorista · GPS ativo',notificationBody:'Localização compartilhada enquanto você está online. Para parar, fique offline no aplicativo.',notificationColor:'#22734f',killServiceOnDestroy:true},
    });
  },
  stopNative,
});

// Loaded by the root layout, including headless native launches (no mounted React screen).
if(supported&&!TaskManager.isTaskDefined(taskName)) TaskManager.defineTask<{locations:Location.LocationObject[]}>(taskName,async({data,error})=>{
  if(error) {problem='O GPS foi interrompido. Confira as permissões e reative no aplicativo.';await tracker.stop().catch(()=>{});return;}
  try {
    if(data?.locations) {
      await tracker.publish(data.locations.map(point=>({lat:point.coords.latitude,lng:point.coords.longitude,accuracy:point.coords.accuracy,timestamp:point.timestamp})));
      problem='';
    }
  } catch {
    // A later fresh location retries; never replay a location history after reconnecting.
    problem='Não foi possível enviar a localização. Confira a internet; uma nova leitura tentará novamente.';
  }
});

export async function startBackgroundLocation(userId:string) {
  if(!supported||!await TaskManager.isAvailableAsync()) throw new Error('Use o app Motorista instalado para ativar o GPS em segundo plano.');
  if(AppState.currentState!=='active') throw new Error('Volte ao aplicativo para ativar o GPS.');
  if(!await Location.hasServicesEnabledAsync()) throw new Error('Ative a localização nos ajustes do aparelho.');
  const foreground=await Location.requestForegroundPermissionsAsync();
  if(!foreground.granted) throw new Error('Permita o acesso à localização para ativar o GPS.');
  if(foreground.android?.accuracy==='coarse'||foreground.ios?.accuracy==='reduced') throw new Error('Ative a localização precisa nos ajustes do aplicativo para acompanhar as corridas.');
  const background=await Location.requestBackgroundPermissionsAsync();
  if(!background.granted) throw new Error('Nos ajustes, permita a localização “Sempre” ou “Permitir o tempo todo” e tente novamente.');
  const {data:{session},error}=await supabase!.auth.getSession();
  if(error) throw error;
  if(!session||session.user.id!==userId) throw new Error('Entre novamente com sua conta de motorista.');
  // Rewrite existing pre-upgrade Keychain chunks with background-compatible accessibility.
  const saved=await supabase!.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token});
  if(saved.error) throw saved.error;
  problem='';
  return tracker.start(userId);
}
export async function stopBackgroundLocation() {
  if(!supported) return;
  await tracker.stop();
}
export async function backgroundLocationStatus(userId:string) {
  if(!supported) return {enabled:false,message:''};
  const owner=await readOwner();
  const running=await Location.hasStartedLocationUpdatesAsync(taskName);
  const permission=await Location.getBackgroundPermissionsAsync();
  if(owner?.userId!==userId||!running||!permission.granted) {
    if(owner||running) await tracker.stop();
    return {enabled:false,message:problem};
  }
  return {enabled:true,message:problem};
}
