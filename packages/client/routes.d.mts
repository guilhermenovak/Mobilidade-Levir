import type { GeoPoint } from './geo.mjs';
export function decodePolyline(encoded?: string | null): GeoPoint[];
export function quoteExpired(quote?: {quoteId?: string; expiresAt?: string} | null, now?: number): boolean;
export function routesRequest(origin: GeoPoint, destination: GeoPoint): Record<string, unknown>;
