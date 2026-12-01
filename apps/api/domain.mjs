import { id } from "./store.mjs";

export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export const ensure = (condition, message, status = 400) => {
  if (!condition) throw new AppError(message, status);
};
export const activeRide = (ride) =>
  !["COMPLETED", "CANCELLED"].includes(ride.status);
export function text(value, name, max = 160) {
  ensure(
    typeof value === "string" &&
      value.trim().length > 0 &&
      value.trim().length <= max,
    `${name} inválido.`,
  );
  return value.trim();
}
export function coords(value) {
  ensure(
    value &&
      Number.isFinite(value.lat) &&
      Number.isFinite(value.lng) &&
      Math.abs(value.lat) <= 90 &&
      Math.abs(value.lng) <= 180,
    "Coordenadas inválidas.",
  );
  return { lat: value.lat, lng: value.lng };
}
export function distance(a, b) {
  const rad = (n) => (n * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) *
      Math.cos(rad(b.lat)) *
      Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function quote(origin, destination) {
  // Aproximação demonstrativa, sem consulta a rotas viárias.
  const km = Math.max(
    0.5,
    distance(coords(origin), coords(destination)) * 1.35,
  );
  return {
    distanceKm: Math.round(km * 10) / 10,
    durationMin: Math.max(3, Math.ceil(km * 3)),
    fareCents: Math.max(1200, Math.round(500 + km * 250)),
    simulated: true,
  };
}
export function requestRide(data, user, body) {
  ensure(
    user.role === "passenger",
    "Somente passageiros podem solicitar corridas.",
    403,
  );
  ensure(
    !data.rides.some((r) => r.passengerId === user.id && activeRide(r)),
    "Você já tem uma corrida ativa.",
    409,
  );
  const origin = {
    ...coords(body.origin),
    label: text(body.origin?.label, "Origem"),
  };
  const destination = {
    ...coords(body.destination),
    label: text(body.destination?.label, "Destino"),
  };
  ensure(
    distance(origin, destination) >= 0.1,
    "Selecione um destino diferente da origem.",
  );
  const ride = {
    id: id(),
    passengerId: user.id,
    driverId: null,
    origin,
    destination,
    ...quote(origin, destination),
    status: "SEARCHING",
    createdAt: new Date().toISOString(),
    paymentStatus: "NOT_CHARGED",
    history: [{ status: "SEARCHING", at: new Date().toISOString() }],
  };
  data.rides.unshift(ride);
  return ride;
}
export function availableRide(data, user, ride) {
  return (
    user.role === "driver" &&
    user.approved &&
    user.online &&
    ride.status === "SEARCHING" &&
    !data.rides.some((r) => r.driverId === user.id && activeRide(r)) &&
    Number.isFinite(user.lat) &&
    distance(user, ride.origin) <= 15
  );
}
export function acceptRide(data, user, ride) {
  ensure(
    availableRide(data, user, ride),
    "Corrida indisponível. Verifique sua aprovação, disponibilidade e distância.",
    409,
  );
  ride.driverId = user.id;
  setStatus(ride, "ACCEPTED");
  return ride;
}
function setStatus(ride, status) {
  ride.status = status;
  ride.history.push({ status, at: new Date().toISOString() });
}
export function transitionRide(data, user, ride, status) {
  if (status === "CANCELLED") {
    ensure(
      user.id === ride.passengerId ||
        user.id === ride.driverId ||
        user.role === "admin",
      "Acesso negado.",
      403,
    );
    ensure(
      ["SEARCHING", "ACCEPTED", "ARRIVED"].includes(ride.status),
      "Esta corrida não pode mais ser cancelada.",
      409,
    );
    setStatus(ride, status);
    return ride;
  }
  ensure(
    user.role === "driver" && ride.driverId === user.id,
    "Somente o motorista desta corrida pode avançar a viagem.",
    403,
  );
  const next = {
    ACCEPTED: "ARRIVED",
    ARRIVED: "IN_PROGRESS",
    IN_PROGRESS: "COMPLETED",
  };
  ensure(next[ride.status] === status, "Transição de corrida inválida.", 409);
  if (status === "COMPLETED") {
    const commissionCents = Math.round(ride.fareCents * 0.2);
    const rental = data.rentals.find((r) => r.driverId === user.id && r.active);
    const day = new Date().toISOString().slice(0, 10); // Dia contábil UTC no protótipo.
    const deducted = data.transactions
      .filter((t) => t.driverId === user.id && t.day === day)
      .reduce((sum, t) => sum + t.rentalCents, 0);
    const rentalCents = rental
      ? Math.min(
          ride.fareCents - commissionCents,
          Math.max(0, rental.dailyCents - deducted),
        )
      : 0;
    ensure(
      !data.transactions.some((t) => t.rideId === ride.id),
      "Corrida já contabilizada.",
      409,
    );
    data.transactions.push({
      id: id(),
      rideId: ride.id,
      driverId: user.id,
      grossCents: ride.fareCents,
      commissionCents,
      rentalCents,
      netCents: ride.fareCents - commissionCents - rentalCents,
      day,
      createdAt: new Date().toISOString(),
      simulated: true,
    });
    ride.paymentStatus = "SIMULATED";
    ride.completedAt = new Date().toISOString();
  }
  setStatus(ride, status);
  return ride;
}
