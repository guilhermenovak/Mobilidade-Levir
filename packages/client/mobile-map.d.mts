import type { GeoPoint } from "./geo.mjs";
export type MapPoint = GeoPoint & { id: string; type: string; label: string };
export function mapPoints(input: {
  drivers?: {
    id: string;
    name?: string;
    lat?: number | null;
    lng?: number | null;
  }[];
  origin?: (GeoPoint & { label: string }) | null;
  destination?: (GeoPoint & { label: string }) | null;
}): MapPoint[];
export function serializeScript(value: unknown): string;
export function parseMapMessage(
  raw: string,
): { type: "ready" } | { type: "error"; message: string } | null;
export function createMapHtml(config: {
  apiKey: string;
  mapId?: string;
}): string;
