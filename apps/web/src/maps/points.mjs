export function validPoint(point) {
  return (
    !!point &&
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lng) <= 180
  );
}
export function watchDevicePoint(onPoint,onError,geolocation=globalThis.navigator?.geolocation) {
  if(!geolocation) {onError(new Error('GPS não disponível neste navegador.'));return ()=>{};}
  const id=geolocation.watchPosition(position=>{
    const point={lat:position.coords.latitude,lng:position.coords.longitude,accuracy:position.coords.accuracy};
    if(validPoint(point)) onPoint(point);
  },error=>onError(new Error(error.code===1?'Permita o acesso ao GPS para atualizar sua posição.':'Não foi possível atualizar o GPS. Verifique o sinal.')),
  {enableHighAccuracy:true,timeout:15000,maximumAge:5000});
  return ()=>geolocation.clearWatch(id);
}
export function normalizePlace(place) {
  if (!place?.location)
    throw new Error("O endereço escolhido não possui uma localização válida.");
  const point = { lat: place.location.lat(), lng: place.location.lng() };
  if (!validPoint(point))
    throw new Error("O endereço escolhido não possui uma localização válida.");
  const label = (place.formattedAddress || place.displayName || "").trim();
  if (!label) throw new Error("Selecione um endereço com nome ou descrição.");
  return { ...point, label: label.slice(0, 160) };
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
export function buildMapPoints({
  drivers = [],
  rides = [],
  origin,
  destination,
} = {}) {
  const points = new Map();
  function add(id, type, value, label) {
    if (validPoint(value))
      points.set(id, {
        id,
        type,
        position: { lat: value.lat, lng: value.lng },
        label: label || value.label || "",
      });
  }
  for (const driver of drivers)
    add(`driver-${driver.id}`, "driver", driver, driver.name || "Motorista");
  for (const ride of rides) {
    add(`ride-${ride.id}-origin`, "origin", ride.origin);
    add(`ride-${ride.id}-destination`, "destination", ride.destination);
  }
  if (origin) add("selected-origin", "origin", origin);
  if (destination) add("selected-destination", "destination", destination);
  return [...points.values()].sort((a, b) => a.id.localeCompare(b.id));
}
export function getDevicePoint(
  geolocation = globalThis.navigator?.geolocation,
) {
  return new Promise((resolve, reject) => {
    if (!geolocation) {
      reject(new Error("GPS não disponível neste navegador."));
      return;
    }
    geolocation.getCurrentPosition(
      (position) => {
        const point = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          label: "Minha localização",
        };
        if (!validPoint(point)) {
          reject(new Error("O dispositivo retornou coordenadas inválidas."));
          return;
        }
        resolve({ ...point, accuracy: position.coords.accuracy });
      },
      (error) =>
        reject(
          new Error(
            error.code === 1
              ? "Permita o acesso à localização ou escolha o endereço na busca."
              : "Não foi possível obter sua localização. Tente novamente.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  });
}
