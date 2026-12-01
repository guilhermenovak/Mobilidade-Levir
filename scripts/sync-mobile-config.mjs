import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { readConfig } from "../apps/api/config.mjs";
const config = readConfig();
const file = new URL("../apps/mobile/.env", import.meta.url);
let contents = existsSync(file) ? readFileSync(file, "utf8") : "";
const values = {
  ...(process.env.EXPO_PUBLIC_EAS_PROJECT_ID ? {EXPO_PUBLIC_EAS_PROJECT_ID:process.env.EXPO_PUBLIC_EAS_PROJECT_ID} : {}),
  EXPO_PUBLIC_BACKEND: config.backend,
  EXPO_PUBLIC_SUPABASE_URL: process.env.SUPABASE_URL || "",
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
    process.env.SUPABASE_PUBLISHABLE_KEY || "",
  EXPO_PUBLIC_PHONE_AUTH_ENABLED: String(config.phoneAuthEnabled),
  EXPO_PUBLIC_GOOGLE_MAPS_BROWSER_KEY: config.maps.browserKey,
  EXPO_PUBLIC_GOOGLE_MAPS_KEY_MODE: config.maps.keyMode,
  EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID: config.maps.mapId,
};
for (const [name, value] of Object.entries(values)) {
  const line = `${name}=${value}`;
  const pattern = new RegExp(`^${name}=.*$`, "m");
  contents = pattern.test(contents)
    ? contents.replace(pattern, () => line)
    : `${contents.trimEnd()}\n${line}\n`;
}
writeFileSync(file, contents, "utf8");
console.log(
  JSON.stringify({
    mobileConfigUpdated: true,
    backend: config.backend,
    mapsEnabled: config.maps.enabled,
    mapKeyMode: config.maps.keyMode,
  }),
);
