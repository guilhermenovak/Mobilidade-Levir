/** Mantém o contrato do primeiro protótipo sobre RPCs transacionais e RLS. */
export function camelize(value) {
  if (Array.isArray(value)) return value.map(camelize);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()),
        camelize(item),
      ]),
    );
  return value;
}
export function createTransport(client) {
  return async function request(path, method = "GET", body = {}) {
    let name,
      args = {};
    if (path === "/state" && method === "GET") name = "get_state";
    else if (path === '/realtime/status' && method === 'GET') name = 'realtime_status';
    else if (path === '/push/device' && method === 'POST') {
      name = 'register_push_device'; args = {p_token:body.token,p_platform:body.platform,p_project_id:body.projectId};
    } else if (path === '/push/device' && method === 'DELETE') {
      name = 'revoke_push_device'; args = {p_token:body.token};
    }
    else if (path === "/profile" && method === "PATCH") {
      name = "update_profile";
      args = {
        p_name: body.name,
        p_phone: (body.phone || "").replace(/\D/g, ""),
      };
    } else if (path === "/driver/availability" && method === "PATCH") {
      name = "set_driver_availability";
      args = {
        p_online: body.online,
        p_lat: body.lat ?? null,
        p_lng: body.lng ?? null,
      };
    } else if (path === "/driver/location" && method === "PATCH") {
      name = "update_driver_location";
      args = { p_lat: body.lat, p_lng: body.lng };
    } else if (["/quotes", "/rides"].includes(path) && method === "POST") {
      name = path === "/quotes" ? "quote_ride" : "request_ride";
      args = { p_origin: body.origin, p_destination: body.destination };
      if (path === "/rides" && body.quoteId) args.p_quote_id = body.quoteId;
    } else if (/^\/rides\/[^/]+\/route$/.test(path) && method === "GET") {
      name = "ride_route";
      args = { p_ride_id: path.split("/")[2] };
    } else if (
      /^\/rides\/[^/]+\/(accept|status)$/.test(path) &&
      method === "POST"
    ) {
      const [, , rideId, action] = path.split("/");
      name = action === "accept" ? "accept_ride" : "transition_ride";
      args = {
        p_ride_id: rideId,
        ...(action === "status" ? { p_status: body.status } : {}),
      };
    } else if (
      /^\/drivers\/[^/]+\/approval$/.test(path) &&
      method === "PATCH"
    ) {
      name = "approve_driver";
      args = { p_driver_id: path.split("/")[2], p_approved: body.approved };
    } else if (path === "/vehicles" && method === "POST") {
      name = "create_vehicle";
      args = { p_plate: body.plate, p_model: body.model, p_year: body.year };
    } else if (path === "/rentals" && method === "POST") {
      name = "create_rental";
      args = {
        p_driver_id: body.driverId,
        p_vehicle_id: body.vehicleId,
        p_daily_cents: body.dailyCents,
      };
    } else if (/^\/rentals\/[^/]+\/end$/.test(path) && method === "POST") {
      name = "end_rental";
      args = { p_rental_id: path.split("/")[2] };
    } else throw new Error("Operação indisponível no backend Supabase.");
    const { data, error } = await client.rpc(name, args);
    if (error) {
      const failure = new Error(
        error.message || "Não foi possível concluir a operação.",
      );
      failure.status =
        error.code === "42501" ? 403 : /^23/.test(error.code || "") ? 409 : 400;
      failure.code = error.code;
      throw failure;
    }
    return camelize(data);
  };
}
