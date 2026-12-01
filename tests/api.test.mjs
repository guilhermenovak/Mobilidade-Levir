import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../apps/api/server.mjs";

async function setup(t, dataPath = null) {
  const server = createApp({ dataPath });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(
    () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  );
  const url = `http://127.0.0.1:${server.address().port}/api`;
  async function call(path, method = "GET", body, token) {
    const res = await fetch(`${url}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, body: await res.json() };
  }
  const login = async (email) =>
    (await call("/auth/login", "POST", { email, password: "demo1234" })).body
      .token;
  return { call, login };
}
const route = {
  origin: { label: "Sé", lat: -23.5505, lng: -46.6333 },
  destination: { label: "Paulista", lat: -23.5614, lng: -46.6559 },
};

test("servidor entrega HTML e arquivos JavaScript", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "mobilidade-web-"));
  writeFileSync(
    join(dir, "index.html"),
    '<!doctype html><title>Mobilidade</title><script src="/app.js"></script>',
  );
  writeFileSync(join(dir, "app.js"), 'console.log("Mobilidade")');
  const server = createApp({ dataPath: null, webPath: dir });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(
    () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          rmSync(dir, { recursive: true, force: true });
          resolve();
        });
      }),
  );
  const url = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(url);
  assert.equal(response.status, 200);
  assert.ok((await response.text()).includes("Mobilidade"));
  const javascript = await fetch(`${url}/app.js`);
  assert.equal(javascript.status, 200);
  assert.ok(javascript.headers.get("content-type").includes("javascript"));
});

test("ciclo completo, concorrência no aceite e contabilização única", async (t) => {
  const { call, login } = await setup(t);
  const passenger = await login("passageiro@demo.local");
  const driver = await login("motorista@demo.local");
  const admin = await login("admin@demo.local");
  await call(
    "/drivers/driver-pending/approval",
    "PATCH",
    { approved: true },
    admin,
  );
  const second = await login("juliana@demo.local");
  await call(
    "/driver/availability",
    "PATCH",
    { online: true, lat: -23.55, lng: -46.63 },
    second,
  );
  const { body: ride, status } = await call("/rides", "POST", route, passenger);
  assert.equal(status, 200);
  assert.equal((await call("/rides", "POST", route, passenger)).status, 409);
  const results = await Promise.all([
    call(`/rides/${ride.id}/accept`, "POST", {}, driver),
    call(`/rides/${ride.id}/accept`, "POST", {}, second),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const assigned = results[0].status === 200 ? driver : second;
  assert.equal(
    (
      await call(
        `/rides/${ride.id}/status`,
        "POST",
        { status: "COMPLETED" },
        assigned,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await call(
        `/rides/${ride.id}/status`,
        "POST",
        { status: "ARRIVED" },
        passenger,
      )
    ).status,
    403,
  );
  for (const status of ["ARRIVED", "IN_PROGRESS", "COMPLETED"])
    assert.equal(
      (await call(`/rides/${ride.id}/status`, "POST", { status }, assigned))
        .status,
      200,
    );
  assert.equal(
    (
      await call(
        `/rides/${ride.id}/status`,
        "POST",
        { status: "COMPLETED" },
        assigned,
      )
    ).status,
    409,
  );
  const state = (await call("/state", "GET", null, admin)).body;
  assert.equal(state.transactions.length, 1);
  const tx = state.transactions[0];
  assert.equal(
    tx.grossCents,
    tx.commissionCents + tx.rentalCents + tx.netCents,
  );
  assert.ok(tx.netCents >= 0);
  assert.equal(state.rides[0].paymentStatus, "SIMULATED");
});
test("autorização, isolamento de dados e aprovação", async (t) => {
  const { call, login } = await setup(t);
  assert.equal((await call("/state")).status, 401);
  const passenger = await login("passageiro@demo.local");
  const driver = await login("motorista@demo.local");
  const pending = await login("juliana@demo.local");
  assert.equal(
    (
      await call(
        "/driver/availability",
        "PATCH",
        { online: true, lat: 0, lng: 0 },
        pending,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        "/drivers/driver-pending/approval",
        "PATCH",
        { approved: true },
        passenger,
      )
    ).status,
    403,
  );
  assert.equal((await call("/rides", "POST", route, driver)).status, 403);
  assert.equal(
    (
      await call("/auth/register", "POST", {
        email: "root@example.com",
        password: "12345678",
        role: "admin",
        name: "Root",
      })
    ).status,
    400,
  );
  const state = (await call("/state", "GET", null, passenger)).body;
  assert.equal(state.users.length, 1);
  assert.equal(state.users[0].passwordHash, undefined);
  assert.equal(state.transactions.length, 0);
  const other = (
    await call("/auth/register", "POST", {
      email: "other@example.com",
      password: "12345678",
      role: "passenger",
      name: "Outra pessoa",
    })
  ).body.token;
  const ride = (await call("/rides", "POST", route, passenger)).body;
  assert.equal(
    (
      await call(
        `/rides/${ride.id}/status`,
        "POST",
        { status: "CANCELLED" },
        other,
      )
    ).status,
    403,
  );
  assert.equal((await call("/state", "GET", null, other)).body.rides.length, 0);
  await call("/auth/logout", "POST", {}, passenger);
  assert.equal((await call("/state", "GET", null, passenger)).status, 401);
});
test("cancelamento não lança valores e libera nova solicitação", async (t) => {
  const { call, login } = await setup(t);
  const passenger = await login("passageiro@demo.local");
  const ride = (await call("/rides", "POST", route, passenger)).body;
  assert.equal(
    (
      await call(
        `/rides/${ride.id}/status`,
        "POST",
        { status: "CANCELLED" },
        passenger,
      )
    ).status,
    200,
  );
  assert.equal(
    (await call("/state", "GET", null, passenger)).body.transactions.length,
    0,
  );
  assert.equal((await call("/rides", "POST", route, passenger)).status, 200);
});
test("retenção limitada à diária, sem saldo líquido negativo", async (t) => {
  const { call, login } = await setup(t);
  const passenger = await login("passageiro@demo.local");
  const driver = await login("motorista@demo.local");
  for (let i = 0; i < 12; i++) {
    const ride = (await call("/rides", "POST", route, passenger)).body;
    assert.equal(
      (await call(`/rides/${ride.id}/accept`, "POST", {}, driver)).status,
      200,
    );
    for (const status of ["ARRIVED", "IN_PROGRESS", "COMPLETED"])
      await call(`/rides/${ride.id}/status`, "POST", { status }, driver);
  }
  const state = (await call("/state", "GET", null, driver)).body;
  assert.equal(state.transactions.length, 12);
  assert.equal(
    state.transactions.reduce((sum, t) => sum + t.rentalCents, 0),
    8000,
  );
  assert.ok(state.transactions.every((t) => t.netCents >= 0));
  assert.ok(state.transactions.some((t) => t.netCents > 0));
});
test("validações de coordenadas, frota e exclusividade de locação", async (t) => {
  const { call, login } = await setup(t);
  const admin = await login("admin@demo.local");
  const passenger = await login("passageiro@demo.local");
  assert.equal(
    (
      await call(
        "/rides",
        "POST",
        { ...route, origin: { label: "Inválido", lat: 100, lng: 0 } },
        passenger,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await call(
        "/rides",
        "POST",
        { ...route, destination: route.origin },
        passenger,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await call(
        "/vehicles",
        "POST",
        { plate: "invalida", model: "Teste", year: 2024 },
        admin,
      )
    ).status,
    400,
  );
  const vehicle = await call(
    "/vehicles",
    "POST",
    { plate: "ABC1D23", model: "Teste", year: 2024 },
    admin,
  );
  assert.equal(vehicle.status, 200);
  assert.equal(
    (
      await call(
        "/vehicles",
        "POST",
        { plate: "ABC1D23", model: "Teste", year: 2024 },
        admin,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await call(
        "/rentals",
        "POST",
        {
          driverId: "driver-demo",
          vehicleId: vehicle.body.id,
          dailyCents: 5000,
        },
        admin,
      )
    ).status,
    409,
  );
  await call(
    "/drivers/driver-pending/approval",
    "PATCH",
    { approved: true },
    admin,
  );
  assert.equal(
    (
      await call(
        "/rentals",
        "POST",
        {
          driverId: "driver-pending",
          vehicleId: vehicle.body.id,
          dailyCents: 5000,
        },
        admin,
      )
    ).status,
    200,
  );
});
test("persiste dados e invalida sessões após reiniciar o servidor", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "mobilidade-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "store.json");
  const first = await setup(t, path);
  const token = await first.login("passageiro@demo.local");
  const ride = (await first.call("/rides", "POST", route, token)).body;
  const second = await setup(t, path);
  assert.equal((await second.call("/state", "GET", null, token)).status, 401);
  const state = (
    await second.call(
      "/state",
      "GET",
      null,
      await second.login("passageiro@demo.local"),
    )
  ).body;
  assert.equal(state.rides[0].id, ride.id);
});
