import * as Location from "expo-location";
import { createPlacesSearch } from "../../../../packages/client/places-search.mjs";
import type { Place } from "./session";

export const mapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_BROWSER_KEY || "";
export const mapsMode = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY_MODE || "demo";
export const mapsEnabled = !!mapsKey;
export const mapsId =
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID";
export const searchPlaces = createPlacesSearch({ apiKey: mapsKey });
export async function deviceLocation(): Promise<
  Place & { accuracy: number | null }
> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted")
    throw new Error(
      "Permita o acesso ao GPS ou escolha a origem pela busca de endereços.",
    );
  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });
  return {
    lat: position.coords.latitude,
    lng: position.coords.longitude,
    label: "Minha localização",
    accuracy: position.coords.accuracy,
  };
}
