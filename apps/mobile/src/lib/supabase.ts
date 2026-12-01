import "react-native-url-polyfill/auto";
import { AppState } from "react-native";
import { createClient, processLock } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import * as Linking from "expo-linking";
import { createSecureStorage } from "../../../../packages/client/secure-storage.mjs";
import { createTransport } from "../../../../packages/client/transport.mjs";
import { appRole,appScheme } from './audience';
const backend = process.env.EXPO_PUBLIC_BACKEND || "demo";
export const isSupabase = backend !== "demo";
export const phoneAuthEnabled =
  process.env.EXPO_PUBLIC_PHONE_AUTH_ENABLED === "true";
const url = process.env.EXPO_PUBLIC_SUPABASE_URL || "";
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
let configError = "";
if (isSupabase) {
  try {
    if (backend !== "supabase")
      throw new Error("EXPO_PUBLIC_BACKEND deve ser demo ou supabase.");
    const parsed = new URL(url);
    if (
      parsed.protocol !== "https:" &&
      !(
        parsed.protocol === "http:" &&
        ["127.0.0.1", "localhost"].includes(parsed.hostname)
      )
    )
      throw new Error("A URL Supabase precisa usar HTTPS.");
    let role = "";
    try {
      role = JSON.parse(
        atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
      ).role;
    } catch {}
    if (!key.startsWith("sb_publishable_") && role !== "anon")
      throw new Error(
        "Configure somente a chave publishable/anon do Supabase.",
      );
  } catch (err) {
    configError = (err as Error).message || "Configuração Supabase inválida.";
  }
}
export { configError };
export const supabase =
  isSupabase && !configError
    ? createClient(url, key, {
        auth: {
          storage: createSecureStorage({
            getItemAsync:SecureStore.getItemAsync,
            deleteItemAsync:SecureStore.deleteItemAsync,
            // The driver task must refresh its authenticated session with the screen locked.
            setItemAsync:(key,value)=>SecureStore.setItemAsync(key,value,appRole==='driver'
              ? {keychainAccessible:SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY}:undefined),
          }),
          storageKey: `mobilidade-${appRole}-auth`,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          flowType: "implicit",
          lock: processLock,
        },
      })
    : null;
export const dataRequest = supabase ? createTransport(supabase) : null;
let recoveryUserId: string | null = null;
export function canResetPassword(userId?: string) {
  return !!userId && recoveryUserId === userId;
}
export function clearRecovery() {
  recoveryUserId = null;
}
export const authRedirect = (path: "reset" | "callback") =>
  Linking.createURL(`auth/${path}`,{scheme:appScheme});
export function startAuthRefresh() {
  if (!supabase) return () => {};
  if (AppState.currentState === "active") supabase.auth.startAutoRefresh();
  const subscription = AppState.addEventListener("change", (state) => {
    if (state === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
  return () => {
    subscription.remove();
    supabase.auth.stopAutoRefresh();
  };
}
export async function receiveAuthLink(url: string) {
  if (!supabase) return false;
  const parsed = new URL(url);
  if (![`${appScheme}:`, "exp:", "exps:"].includes(parsed.protocol)) return false;
  const path = (
    parsed.hostname === "auth" ? `auth${parsed.pathname}` : parsed.pathname
  ).replace(/\/$/, "");
  if (!/auth\/(reset|callback)$/.test(path)) return false;
  const params = new URLSearchParams(parsed.hash.replace(/^#/, ""));
  if (params.get("error_description"))
    throw new Error(params.get("error_description")!);
  const access_token = params.get("access_token"),
    refresh_token = params.get("refresh_token");
  if (!access_token || !refresh_token) return false;
  const { data, error } = await supabase.auth.setSession({
    access_token,
    refresh_token,
  });
  if (error) throw error;
  const recovery = path.endsWith("reset") && params.get("type") === "recovery";
  recoveryUserId = recovery ? data.user?.id || null : null;
  return recovery;
}
export function validatePhone(phone: string) {
  const value = phone.replace(/[\s()-]/g, "");
  if (!/^\+[1-9][0-9]{9,14}$/.test(value))
    throw new Error("Use o formato +5511999999999.");
  return value;
}
