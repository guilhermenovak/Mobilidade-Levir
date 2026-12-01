export type GeoPoint = { lat: number; lng: number };
export function validPoint(point: unknown): point is GeoPoint;
export function nearbyPoints(a: unknown, b: unknown): boolean;
export function journeyKey(
  origin: (GeoPoint & { label: string }) | null,
  destination: (GeoPoint & { label: string }) | null,
): string | null;
