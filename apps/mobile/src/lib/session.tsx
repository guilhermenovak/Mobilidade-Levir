import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useRef,
} from "react";
import { AppState, Vibration } from 'react-native';
import { createStateSync } from '../../../../packages/client/state-sync.mjs';
import type { SyncStatus } from '../../../../packages/client/state-sync.mjs';
import { unregisterDevice } from './notifications';
import { createOfferTracker } from '../../../../packages/client/ride-alerts.mjs';
import { requireAppRole } from '../../../../packages/client/app-role.mjs';
import { appRole } from './audience';
import {stopBackgroundLocation} from './background-location';
import * as Linking from "expo-linking";
import { router } from "expo-router";
import {
  isSupabase,
  supabase,
  dataRequest,
  configError,
  authRedirect,
  receiveAuthLink,
  startAuthRefresh,
  clearRecovery,
} from "./supabase";

export type Person = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  role: "admin" | "driver" | "passenger";
  approved?: boolean;
  online?: boolean;
  lat?: number | null;
  lng?: number | null;
};
export type Place = { label: string; lat: number; lng: number };
export type Ride = {
  quoteId?: string;
  routeProvider?: string;
  id: string;
  passengerId: string;
  driverId: string | null;
  origin: Place;
  destination: Place;
  status: string;
  fareCents: number;
  distanceKm: number;
  durationMin: number;
};
export type Transaction = {
  id: string;
  grossCents: number;
  commissionCents: number;
  rentalCents: number;
  netCents: number;
  createdAt: string;
};
type State = {
  user: Person;
  users: Person[];
  rides: Ride[];
  transactions: Transaction[];
};
export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || "http://127.0.0.1:3001"
).replace(/\/$/, "");
export const money = (n: number) =>
  (n / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const statuses: Record<string, string> = {
  SEARCHING: "Buscando motorista",
  ACCEPTED: "A caminho",
  ARRIVED: "Motorista chegou",
  IN_PROGRESS: "Em andamento",
  COMPLETED: "Finalizada",
  CANCELLED: "Cancelada",
};
export const places: Place[] = [
  { label: "Praça da Sé", lat: -23.5505, lng: -46.6333 },
  { label: "Av. Paulista · MASP", lat: -23.5614, lng: -46.6559 },
  { label: "Parque Ibirapuera", lat: -23.5874, lng: -46.6576 },
  { label: "Pinacoteca", lat: -23.5345, lng: -46.6339 },
];
type SessionContext = {
  state: State | null;
  error: string;
  busy: boolean;
  initialized: boolean;
  message: string;
  syncStatus: SyncStatus;
  foreground: boolean;
  refresh: () => Promise<void>;
  rideAlert: {id:string;count:number} | null;
  dismissRideAlert: () => void;
  request: <T = unknown>(
    path: string,
    method?: string,
    body?: unknown,
  ) => Promise<T>;
  login: (
    email: string,
    password: string,
    registration?: { name: string; role: string },
  ) => Promise<void>;
  logout: () => Promise<void>;
  mutate: (path: string, method: string, body: unknown) => Promise<boolean>;
};
const Context = createContext<SessionContext | null>(null);
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState("");
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [initialized, setInitialized] = useState(!isSupabase);
  const [message, setMessage] = useState("");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting');
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [userId, setUserId] = useState('');
  const [rideAlert,setRideAlert]=useState<{id:string;count:number}|null>(null);
  const offers=useRef(createOfferTracker());
  const stateSync = useRef<ReturnType<typeof createStateSync<State>> | null>(null);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', status => setForeground(status === 'active'));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!isSupabase) return;
    let alive = true;
    const client = supabase;
    if (!client) {
      Promise.resolve().then(() => {
        if (alive) {
          setError(configError);
          setInitialized(true);
        }
      });
      return () => {
        alive = false;
      };
    }
    client.auth
      .getSession()
      .then(({ data, error }) => {
        if (alive) {
          if (error) setError(error.message);
          setToken(data.session?.access_token || "");
          setUserId(data.session?.user.id || '');
          if(!data.session) void stopBackgroundLocation().catch(()=>{});
          setInitialized(true);
        }
      })
      .catch((err) => {
        if (alive) {
          setError(err.message);
          setInitialized(true);
        }
      });
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      if (alive) {
        setToken(session?.access_token || "");
        setUserId(session?.user.id || '');
        if (!session) {
          void stopBackgroundLocation().catch(()=>{});
          setState(null);
          clearRecovery();
        }
      }
    });
    const stopRefresh = startAuthRefresh();
    async function handleLink(url: string) {
      try {
        const recovered = await receiveAuthLink(url);
        if (alive && recovered) router.replace("/auth/reset");
      } catch (err) {
        if (alive) setError((err as Error).message);
      }
    }
    void Linking.getInitialURL().then((url) => {
      if (url) void handleLink(url);
    });
    const linkingSubscription = Linking.addEventListener(
      "url",
      (event) => void handleLink(event.url),
    );
    return () => {
      alive = false;
      subscription.unsubscribe();
      stopRefresh();
      linkingSubscription.remove();
    };
  }, []);
  const request = useCallback(
    async <T,>(path: string, method = "GET", body?: unknown): Promise<T> => {
      if (isSupabase) {
        if (!dataRequest) throw new Error(configError);
        return dataRequest<T>(path, method, body);
      }
      const response = await fetch(`${API_URL}/api${path}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 401 && token) {
          setToken("");
          setState(null);
        }
        throw new Error(result.error || "Falha ao conectar.");
      }
      return result;
    },
    [token],
  );
  useEffect(() => {
    if (!token || !foreground) return;
    const sync = createStateSync<State>({
      client: isSupabase ? supabase : null, userId,
      load: async () => {
        const value = await request<State>("/state");
        try { requireAppRole(value.user.role,appRole); }
        catch (error) {
          await stopBackgroundLocation();
          setError((error as Error).message); setState(null);
          if(isSupabase) await supabase?.auth.signOut({scope:'local'});
          else {setToken('');setUserId('');}
          throw error;
        }
        return value;
      },
      onState: value => {
        setState(value); setError('');
        const fresh=offers.current.update(value);
        if(fresh.length) {setRideAlert({id:fresh[0].id,count:fresh.length});Vibration.vibrate([0,250,150,250]);}
      },
      onError: err => setError((err as Error).message), onStatus:setSyncStatus,
    });
    stateSync.current = sync;
    return () => {
      sync.stop(); if (stateSync.current === sync) stateSync.current = null;
    };
  }, [token, request, userId, foreground]);
  const refresh = useCallback(async () => { await stateSync.current?.refresh(); }, []);
  async function login(
    email: string,
    password: string,
    registration?: { name: string; role: string },
  ) {
    setBusy(true);
    setError("");
    setMessage("");
    setRideAlert(null);
    try {
      if (isSupabase) {
        if (!supabase) throw new Error(configError);
        if (registration) {
          const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
              data: {...registration,role:appRole},
              emailRedirectTo: authRedirect("callback"),
            },
          });
          if (error) throw error;
          if (!data.session)
            setMessage(
              "Confira seu e-mail e confirme o cadastro antes de entrar.",
            );
        } else {
          const { error } = await supabase.auth.signInWithPassword({
            email,
            password,
          });
          if (error) throw error;
        }
        return;
      }
      const value = await request<{ token: string; user: Person }>(
        registration ? "/auth/register" : "/auth/login",
        "POST",
        { email, password, ...(registration?{...registration,role:appRole}:{}) },
      );
      requireAppRole(value.user.role,appRole);
      setToken(value.token);
      setUserId(value.user.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    await stopBackgroundLocation();
    if (isSupabase) {
      if (state?.user.role==='driver') {
        try { await unregisterDevice(request,state.user.id); } catch {}
        try { await request('/driver/availability','PATCH',{online:false}); } catch {}
      }
      const { error } = await supabase!.auth.signOut({ scope: "local" });
      if (error) {
        setError(error.message);
        throw error;
      }
    } else
      try {
        await request("/auth/logout", "POST");
      } catch {}
    setToken("");
    setUserId('');
    setRideAlert(null);
    setState(null);
    setError("");
    setMessage("");
  }
  async function mutate(path: string, method: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      if(path==='/driver/availability'&&(body as {online?:boolean})?.online===false) await stopBackgroundLocation();
      await request(path, method, body);
      await refresh();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <Context.Provider
      value={{
        state,
        error,
        busy,
        initialized,
        message,
        syncStatus,
        foreground,
        refresh,
        rideAlert,
        dismissRideAlert:()=>setRideAlert(null),
        request,
        login,
        logout,
        mutate,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useSession() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("SessionProvider ausente.");
  return ctx;
}
