import { createClient } from "@supabase/supabase-js";
import { createTransport } from "../../../packages/client/transport.mjs";
import { createBackendGuard } from "./backend-guard.mjs";
export let backend = "demo";
export let phoneAuthEnabled = false;
export let supabase = null;
export let mapsConfig = {
  enabled: false,
  browserKey: "",
  mapId: "DEMO_MAP_ID",
  keyMode:'demo',
};
let currentSession = null;
let transport;
let verifyBackend;
async function loadBackendConfig() {
  const response = await fetch("/api/config", { cache: "no-store" });
  if (!response.ok)
    throw new Error(
      "Não foi possível carregar a configuração. Verifique a conexão e tente novamente.",
    );
  return response.json();
}
export async function ensureBackendCurrent() {
  if (verifyBackend && !(await verifyBackend()))
    throw new Error(
      "O ambiente foi atualizado. Recarregando a tela de acesso…",
    );
}
const recoveryKey = "mobilidade-recovery-user";
export function canResetPassword(userId) {
  return !!userId && sessionStorage.getItem(recoveryKey) === userId;
}
export async function initializeAuth() {
  const config = await loadBackendConfig();
  verifyBackend = createBackendGuard(config, loadBackendConfig, () => {
    sessionStorage.removeItem("mobilidade-session");
    window.location.reload();
  });
  window.addEventListener("focus", () => {
    void ensureBackendCurrent().catch(() => {});
  });
  backend = config.backend;
  phoneAuthEnabled = config.phoneAuthEnabled;
  mapsConfig = config.maps || mapsConfig;
  if (backend !== "supabase") return;
  supabase = createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: {
      storage: sessionStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: "implicit",
    },
  });
  transport = createTransport(supabase);
  supabase.auth.onAuthStateChange((event, session) => {
    currentSession = session;
    if (event === "PASSWORD_RECOVERY" && session)
      sessionStorage.setItem(recoveryKey, session.user.id);
    if (event === "SIGNED_OUT" || event === "SIGNED_IN")
      sessionStorage.removeItem(recoveryKey);
    window.dispatchEvent(new Event("mobilidade-auth"));
  });
  const { data, error } = await supabase.auth.getSession();
  if (error)
    throw new Error(
      "Link de acesso expirado ou inválido. Solicite um novo link.",
    );
  currentSession = data.session;
  if (window.location.pathname === "/auth/callback")
    history.replaceState(null, "", "/");
}
export function getSession() {
  if (backend === "supabase")
    return currentSession ? { token: currentSession.access_token, userId: currentSession.user.id } : null;
  try {
    return JSON.parse(sessionStorage.getItem("mobilidade-session") || "null");
  } catch {
    return null;
  }
}
export async function api(path, method = "GET", body) {
  if (path === "/auth/login" || path === "/auth/register")
    await ensureBackendCurrent();
  if (backend === "supabase") {
    if (path === "/auth/logout") {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      return { ok: true };
    }
    return transport(path, method, body);
  }
  const response = await fetch(`/api${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(getSession()?.token
        ? { Authorization: `Bearer ${getSession().token}` }
        : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const value = await response.json();
  if (!response.ok) {
    if (response.status === 410) await ensureBackendCurrent();
    const error = new Error(value.error || "Não foi possível concluir.");
    error.status = response.status;
    throw error;
  }
  return value;
}
export function checkAuthError(error) {
  if (error) throw new Error(error.message);
}
export function validatePhone(phone) {
  const value = phone.replace(/[\s()-]/g, "");
  if (!/^\+[1-9][0-9]{9,14}$/.test(value))
    throw new Error("Use o formato internacional, por exemplo +5511999999999.");
  return value;
}
