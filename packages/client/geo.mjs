export function validPoint(point) {
  return (
    !!point &&
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lng) <= 180
  );
}
export function nearbyPoints(a, b) {
  if (!validPoint(a) || !validPoint(b)) return false;
  const rad = (n) => (n * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) *
      Math.cos(rad(b.lat)) *
      Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, h))) < 100;
}
export function journeyKey(origin, destination) {
  if (
    !validPoint(origin) ||
    !validPoint(destination) ||
    !origin.label?.trim() ||
    !destination.label?.trim()
  )
    return null;
  return JSON.stringify([
    origin.lat,
    origin.lng,
    origin.label,
    destination.lat,
    destination.lng,
    destination.label,
  ]);
}
