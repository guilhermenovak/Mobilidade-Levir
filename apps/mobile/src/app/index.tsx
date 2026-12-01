import { useCallback, useEffect, useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, useFocusEffect } from "expo-router";
import * as Location from "expo-location";
import { journeyKey, nearbyPoints } from "../../../../packages/client/geo.mjs";
import { money, places, statuses, useSession } from "../lib/session";
import type { Place } from "../lib/session";
import { isSupabase } from "../lib/supabase";
import { deviceLocation, mapsEnabled } from "../lib/maps";
import { AuthScreen } from "../components/AuthScreen";
import { DemoAuthScreen } from "../components/DemoAuthScreen";
import {PassengerHome} from '../components/PassengerHome';
import { TripMap } from "../components/TripMap";
import { Button, styles } from "../components/ui";
import {createLocationPublisher} from '../../../../packages/client/location-publisher.mjs';
import {DriverHome} from '../components/DriverHome';
import {appName} from '../lib/audience';
import {useDriverLocation} from '../components/DriverLocationProvider';

type Quote = { fareCents: number; distanceKm: number; durationMin: number; quoteId?: string; expiresAt?: string; encodedPolyline?: string; routeProvider?: string };
export default function Home() {
  const { state, initialized } = useSession();
  if (!initialized)
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.muted}>Restaurando sua sessão…</Text>
      </SafeAreaView>
    );
  if (!state) return isSupabase ? <AuthScreen /> : <DemoAuthScreen />;
  return <RideWorkspace key={state.user.id} />;
}
function RideWorkspace() {
  const {enabled:backgroundGps}=useDriverLocation();
  const { state, error, busy, request, mutate, foreground, syncStatus } = useSession();
  const user = state!.user;
  const isDriver = user.role === "driver";
  const [origin, setOrigin] = useState<Place | null>(
    mapsEnabled ? null : places[0],
  );
  const [destination, setDestination] = useState<Place | null>(
    mapsEnabled ? null : places[1],
  );
  const [quote, setQuote] = useState<{ key: string; value: Quote } | null>(
    null,
  );
  const [quoteError, setQuoteError] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [locationMessage, setLocationMessage] = useState("");
  const [recalculate, setRecalculate] = useState(0);
  const [rideRoute, setRideRoute] = useState<{id:string; encodedPolyline?: string; error?:string} | null>(null);
  const [locating, setLocating] = useState(false);
  const [gpsUser, setGpsUser] = useState("");
  const gpsEnabled = gpsUser === user.id;
  const key = journeyKey(origin, destination);
  const sameLocation = nearbyPoints(origin, destination);
  const selectedQuote = quote?.key === key ? quote?.value : null;
  const estimate = selectedQuote?.quoteId && state!.rides.some(ride => ride.quoteId === selectedQuote.quoteId) ? null : selectedQuote;
  const estimateError = quoteError?.key === key ? quoteError?.message : "";
  const active = state!.rides.find(
    (r) =>
      !["COMPLETED", "CANCELLED"].includes(r.status) &&
      (isDriver ? r.driverId === user.id : r.passengerId === user.id),
  );
  const activeId = active?.id;
  const activeProvider = active?.routeProvider;
  const counterpart = state!.users.find(
    (u) => u.id === (isDriver ? active?.passengerId : active?.driverId),
  );
  useEffect(() => {
    if (!activeId || activeProvider !== 'google') return;
    let alive = true;
    request<{encodedPolyline?:string}>(`/rides/${activeId}/route`).then(value => {
      if (alive) setRideRoute({id:activeId,...value});
    }).catch(() => { if (alive) setRideRoute({id:activeId,error:'Não foi possível carregar o traçado da viagem.'}); });
    return () => { alive = false; };
  }, [activeId, activeProvider, request]);
  useEffect(() => {
    if (!estimate?.quoteId || activeId) return;
    const timer = setTimeout(() => {
      setQuote(null);
      if (key) setQuoteError({key,message:'A cotação expirou. Recalcule o trajeto para solicitar.'});
    }, Math.max(0, Date.parse(estimate.expiresAt || '') - Date.now()));
    return () => clearTimeout(timer);
  }, [estimate, key, activeId]);
  useEffect(() => {
    if (isDriver || activeId || !key || sameLocation) return;
    let alive = true;
    request<Quote>("/quotes", "POST", { origin, destination })
      .then((value) => {
        if (alive) {
          setQuote({ key, value });
          setQuoteError(null);
        }
      })
      .catch((err) => {
        if (alive) {
          setQuote(null);
          setQuoteError({ key, message: err.message });
        }
      });
    return () => {
      alive = false;
    };
  }, [isDriver, key, sameLocation, origin, destination, request, activeId, recalculate]);
  useFocusEffect(
    useCallback(() => {
      if (!gpsEnabled || !isDriver || !user.online || !foreground || backgroundGps) return;
      let alive = true;
      let watcher: Location.LocationSubscription | undefined;
      const publisher=createLocationPublisher({send:point=>request('/driver/location','PATCH',point),onError:err=>{if(alive)setLocationMessage(err.message);}});
      Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 5000,
          distanceInterval: 15,
        },
        (position) => {
          if (alive)
            publisher.push({
              lat: position.coords.latitude,
              lng: position.coords.longitude,
              accuracy:position.coords.accuracy,
            });
        },
      )
        .then((value) => {
          if (alive) watcher = value;
          else value.remove();
        })
        .catch((err) => {
          if (alive) setLocationMessage(err.message);
        });
      return () => {
        alive = false;
        watcher?.remove();
        publisher.stop();
      };
    }, [gpsEnabled, isDriver, user.online, request, foreground, backgroundGps]),
  );
  async function locateOrigin() {
    setLocating(true);
    setLocationMessage("");
    try {
      const point = await deviceLocation();
      setOrigin({ label: point.label, lat: point.lat, lng: point.lng });
      setLocationMessage(
        `Origem definida pelo GPS${point.accuracy !== null ? ` · precisão aproximada de ${Math.round(point.accuracy)} m` : ""}.`,
      );
    } catch (err) {
      setLocationMessage((err as Error).message);
    } finally {
      setLocating(false);
    }
  }
  async function updateGps() {
    setLocating(true);
    setLocationMessage("");
    try {
      const point = await deviceLocation();
      if (
        await mutate("/driver/location", "PATCH", {
          lat: point.lat,
          lng: point.lng,
        })
      ) {
        setGpsUser(user.id);
        setLocationMessage(
          "GPS ativo enquanto você estiver online e com esta tela aberta.",
        );
      }
    } catch (err) {
      setLocationMessage((err as Error).message);
    } finally {
      setLocating(false);
    }
  }
  async function toggleOnline() {
    setLocating(true);
    setLocationMessage("");
    try {
      if (user.online) {
        if (await mutate("/driver/availability", "PATCH", { online: false }))
          setGpsUser("");
        return;
      }
      const realGps = isSupabase || mapsEnabled;
      const point = realGps
        ? await deviceLocation()
        : { lat: user.lat ?? -23.552, lng: user.lng ?? -46.638 };
      if (
        await mutate("/driver/availability", "PATCH", {
          online: true,
          lat: point.lat,
          lng: point.lng,
        })
      ) {
        if (realGps) setGpsUser(user.id);
        setLocationMessage(
          realGps
            ? "Disponível com sua localização real. GPS ativo nesta tela."
            : "Disponível com posição de demonstração.",
        );
      }
    } catch (err) {
      setLocationMessage((err as Error).message);
    } finally {
      setLocating(false);
    }
  }
  if(!isDriver&&!active) return <PassengerHome name={user.name} userId={user.id} rides={state!.rides} origin={origin} destination={destination} quote={estimate} error={error} quoteError={estimateError} locationMessage={locationMessage} busy={busy} locating={locating} setOrigin={setOrigin} setDestination={setDestination} locateOrigin={locateOrigin} recalculate={()=>{setQuote(null);setQuoteError(null);setRecalculate(value=>value+1);}} requestRide={()=>mutate('/rides','POST',{origin,destination,quoteId:estimate?.quoteId})}/>;
  if(isDriver) return <DriverHome active={active} encodedPolyline={rideRoute?.id===active?.id?rideRoute?.encodedPolyline:undefined} routeError={rideRoute?.id===active?.id?rideRoute?.error:undefined} gpsEnabled={gpsEnabled} locationMessage={locationMessage} locating={locating} toggleOnline={toggleOnline} updateGps={updateGps}/>;
  return <SafeAreaView style={styles.safe}>
    <ScrollView contentContainerStyle={styles.scroll}>
      <Text style={styles.brand}>mobilidade.</Text>
      <Text style={styles.eyebrow}>{appName}</Text>
      <Link href="/profile" style={styles.link}>Meu perfil</Link>
      <Text style={styles.title}>Sua viagem, em movimento.</Text>
      <Text style={styles.muted}>{syncStatus==='live'?'Atualiza??es ao vivo':'Atualiza??o peri?dica ativa'}</Text>
      {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <TripMap origin={active?.origin} destination={active?.destination} encodedPolyline={rideRoute?.id===active?.id?rideRoute?.encodedPolyline:undefined} drivers={state!.users.filter(person=>person.role==='driver')}/>
      {!!rideRoute?.error&&rideRoute.id===active?.id&&<Text style={styles.error}>{rideRoute.error}</Text>}
      {active&&<View style={styles.card}>
        <Text style={styles.pill}>{statuses[active.status]}</Text>
        <Text style={styles.route}>De: {active.origin.label}{'\n'}Para: {active.destination.label}</Text>
        <Text style={styles.value}>{money(active.fareCents)}</Text>
        <Text style={styles.muted}>{active.distanceKm} km ? {active.durationMin} min ? pagamento simulado</Text>
        {counterpart&&<><View style={styles.separator}/><Text style={styles.h2}>{counterpart.name}</Text>{counterpart.phone?<Button secondary title="Conversar pelo WhatsApp" onPress={()=>void Linking.openURL('https://wa.me/'+counterpart.phone).catch(()=>setLocationMessage('N?o foi poss?vel abrir o WhatsApp.'))}/>:<Text style={styles.muted}>Telefone n?o cadastrado.</Text>}</>}
        {['SEARCHING','ACCEPTED','ARRIVED'].includes(active.status)&&<Button secondary disabled={busy} title="Cancelar corrida" onPress={()=>void mutate('/rides/'+active.id+'/status','POST',{status:'CANCELLED'})}/>}
        {!!locationMessage&&<Text style={styles.muted}>{locationMessage}</Text>}
      </View>}
    </ScrollView>
  </SafeAreaView>;
}
