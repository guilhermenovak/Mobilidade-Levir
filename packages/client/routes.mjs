import { validPoint } from './geo.mjs';

// Google encoded polyline, precisão de 5 casas decimais. Entrada limitada para a ponte WebView.
export function decodePolyline(encoded) {
  if (typeof encoded !== 'string' || encoded.length > 30000) return [];
  const points = [];
  let index = 0, lat = 0, lng = 0;
  function number() {
    let value = 0, shift = 0, byte;
    do {
      if (index >= encoded.length || shift > 30) throw new Error('Polyline inválida');
      byte = encoded.charCodeAt(index++) - 63;
      if (byte < 0 || byte > 63) throw new Error('Polyline inválida');
      value |= (byte & 31) << shift;
      shift += 5;
    } while (byte >= 32);
    return value & 1 ? ~(value >> 1) : value >> 1;
  }
  try {
    while (index < encoded.length) {
      lat += number(); lng += number();
      const point = { lat: lat / 1e5, lng: lng / 1e5 };
      if (!validPoint(point) || points.length >= 10000) return [];
      points.push(point);
    }
    return points.length >= 2 ? points : [];
  } catch { return []; }
}

export function quoteExpired(quote, now = Date.now()) {
  return !!quote?.quoteId && (!Number.isFinite(Date.parse(quote.expiresAt)) || Date.parse(quote.expiresAt) <= now);
}

export function routesRequest(origin, destination) {
  if (!validPoint(origin) || !validPoint(destination)) throw new Error('Coordenadas inválidas.');
  const waypoint = ({lat, lng}) => ({ location: { latLng: { latitude: lat, longitude: lng } } });
  return {
    origin: waypoint(origin), destination: waypoint(destination), travelMode: 'DRIVE',
    routingPreference: 'TRAFFIC_UNAWARE', computeAlternativeRoutes: false,
    polylineQuality: 'OVERVIEW', polylineEncoding: 'ENCODED_POLYLINE', languageCode: 'pt-BR', units: 'METRIC',
  };
}
