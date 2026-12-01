import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { camelize } from "../packages/client/transport.mjs";

const ids = {
  passenger: "10000000-0000-4000-8000-000000000001",
  driver: "10000000-0000-4000-8000-000000000002",
  admin: "10000000-0000-4000-8000-000000000003",
  other: "10000000-0000-4000-8000-000000000004",
};
const route = {
  origin: { label: "Sé", lat: -23.5505, lng: -46.6333 },
  destination: { label: "Paulista", lat: -23.5614, lng: -46.6559 },
};
test("migração PostgreSQL: RLS, privilégios, cadastro e corrida transacional", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key,email text,phone text,raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth,public to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(
    readFileSync(
      new URL("../supabase/migrations/202611170001_core.sql", import.meta.url),
      "utf8",
    ),
  );
  for (const [key, id] of Object.entries(ids))
    await db.query(
      "insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)",
      [
        id,
        `${key}@test.local`,
        {
          name: key,
          role:
            key === "driver"
              ? "driver"
              : key === "admin"
                ? "admin"
                : "passenger",
        },
      ],
    );
  // O metadado "admin" do cadastro não pode conceder privilégios.
  assert.equal(
    (await db.query("select role from public.users where id=$1", [ids.admin]))
      .rows[0].role,
    "passenger",
  );
  await db.query(
    "update public.users set role='admin',approved=true where id=$1",
    [ids.admin],
  );
  async function as(role) {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      ids[role] || "",
    ]);
    await db.exec(`set role ${role === "anon" ? "anon" : "authenticated"}`);
  }
  async function rpc(name, args = []) {
    const placeholders = args.map((_, i) => `$${i + 1}`).join(",");
    return camelize(
      (await db.query(`select public.${name}(${placeholders}) as value`, args))
        .rows[0].value,
    );
  }
  await as("anon");
  await assert.rejects(rpc("get_state"), /permission denied/);
  await assert.rejects(
    db.query("select * from public.users"),
    /permission denied/,
  );
  await as("driver");
  await assert.rejects(
    rpc("set_driver_availability", [true, -23.552, -46.638]),
    /não aprovado/,
  );
  await assert.rejects(
    db.query("update public.users set role='admin' where id=$1", [ids.driver]),
    /permission denied/,
  );
  await as("admin");
  await rpc("approve_driver", [ids.driver, true]);
  const vehicle = await rpc("create_vehicle", ["ABC1D23", "Onix", 2024]);
  await rpc("create_rental", [ids.driver, vehicle.id, 8000]);
  await assert.rejects(
    rpc("create_rental", [ids.driver, vehicle.id, 8000]),
    /unique/,
  );
  await as("driver");
  await rpc("set_driver_availability", [true, -23.552, -46.638]);
  await as("passenger");
  assert.equal((await db.query("select * from public.users")).rows.length, 1);
  await assert.rejects(
    rpc("approve_driver", [ids.driver, true]),
    /administrador/,
  );
  await assert.rejects(
    rpc("quote_ride", [{ lat: 91, lng: 0 }, route.destination]),
    /inválidas/,
  );
  const ride = await rpc("request_ride", [route.origin, route.destination]);
  await assert.rejects(
    rpc("request_ride", [route.origin, route.destination]),
    /ativa/,
  );
  await as("other");
  assert.equal((await rpc("get_state")).rides.length, 0);
  assert.equal((await db.query("select * from public.rides")).rows.length, 0);
  await assert.rejects(
    rpc("transition_ride", [ride.id, "CANCELLED"]),
    /negado/,
  );
  await as("driver");
  const calls = await rpc("get_state");
  assert.equal(calls.rides.length, 1);
  assert.equal(calls.users.length, 1);
  // Chamadas são entregues pelo RPC, sem abrir leitura irrestrita da tabela.
  assert.equal((await db.query("select * from public.rides")).rows.length, 0);
  await rpc("accept_ride", [ride.id]);
  await assert.rejects(rpc("accept_ride", [ride.id]), /indisponível/);
  await assert.rejects(
    rpc("transition_ride", [ride.id, "COMPLETED"]),
    /inválida/,
  );
  for (const status of ["ARRIVED", "IN_PROGRESS", "COMPLETED"])
    await rpc("transition_ride", [ride.id, status]);
  await assert.rejects(
    rpc("transition_ride", [ride.id, "COMPLETED"]),
    /inválida/,
  );
  const state = await rpc("get_state");
  assert.equal(state.transactions.length, 1);
  const tx = state.transactions[0];
  assert.equal(
    tx.grossCents,
    tx.commissionCents + tx.rentalCents + tx.netCents,
  );
  assert.ok(tx.netCents >= 0);
  await assert.rejects(
    db.query("delete from public.wallet_transactions"),
    /permission denied/,
  );
  await as("other");
  assert.equal(
    (await db.query("select * from public.wallet_transactions")).rows.length,
    0,
  );
  await as("passenger");
  const finished = await rpc("get_state");
  assert.equal(
    finished.users.find((u) => u.id === ids.driver).lat,
    null,
    "Histórico não deve expor o GPS atual do motorista.",
  );
  assert.equal(
    finished.users.find((u) => u.id === ids.driver).email,
    undefined,
  );
  for (let i = 0; i < 12; i++) {
    await as("passenger");
    const next = await rpc("request_ride", [route.origin, route.destination]);
    await as("driver");
    await rpc("accept_ride", [next.id]);
    for (const status of ["ARRIVED", "IN_PROGRESS", "COMPLETED"])
      await rpc("transition_ride", [next.id, status]);
  }
  const ledger = (await rpc("get_state")).transactions;
  assert.equal(
    ledger.reduce((sum, t) => sum + t.rentalCents, 0),
    8000,
  );
  assert.ok(ledger.every((t) => t.netCents >= 0));
  await as("passenger");
  const cancelled = await rpc("request_ride", [
    route.origin,
    route.destination,
  ]);
  await rpc("transition_ride", [cancelled.id, "CANCELLED"]);
  await as("admin");
  assert.equal((await rpc("get_state")).transactions.length, 13);
  await db.exec("reset role");
  await db.query("update auth.users set raw_user_meta_data=$1 where id=$2", [
    { role: "admin" },
    ids.other,
  ]);
  assert.equal(
    (await db.query("select role from public.users where id=$1", [ids.other]))
      .rows[0].role,
    "passenger",
  );
});
