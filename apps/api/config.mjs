export function readConfig(env = process.env) {
  const browserKey = (env.GOOGLE_MAPS_BROWSER_KEY || "").trim();
  const keyMode=(env.GOOGLE_MAPS_KEY_MODE || 'demo').trim();
  if(!['demo','standard'].includes(keyMode))throw new Error('GOOGLE_MAPS_KEY_MODE deve ser demo ou standard.');
  if(env.NODE_ENV==='production'&&browserKey&&keyMode==='demo')throw new Error('Maps Demo Key é exclusiva para testes. Produção exige uma chave padrão configurada explicitamente.');
  const maps = {
    enabled: !!browserKey,
    browserKey,
    mapId: (env.GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID").trim() || "DEMO_MAP_ID",
    keyMode,
  };
  const backend = env.APP_BACKEND || "demo";
  if (!["demo", "supabase"].includes(backend))
    throw new Error("APP_BACKEND deve ser demo ou supabase.");
  if (env.NODE_ENV === "production" && backend !== "supabase")
    throw new Error("Produção exige APP_BACKEND=supabase.");
  if (backend === "demo")
    return { backend: "demo", phoneAuthEnabled: false, maps };
  let url;
  try {
    url = new URL(env.SUPABASE_URL);
  } catch {
    throw new Error("Configure SUPABASE_URL.");
  }
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )
  )
    throw new Error("SUPABASE_URL deve usar HTTPS (exceto ambiente local).");
  const key = env.SUPABASE_PUBLISHABLE_KEY || "";
  let legacyRole;
  try {
    legacyRole = JSON.parse(
      Buffer.from(key.split(".")[1], "base64url").toString(),
    ).role;
  } catch {}
  if (!key.startsWith("sb_publishable_") && legacyRole !== "anon")
    throw new Error(
      "Use somente a chave publishable/anon. Chaves secretas ou service_role são proibidas nesta configuração.",
    );
  return {
    backend,
    supabaseUrl: url.origin,
    supabasePublishableKey: key,
    phoneAuthEnabled: env.SUPABASE_PHONE_AUTH_ENABLED === "true",
    maps,
  };
}
