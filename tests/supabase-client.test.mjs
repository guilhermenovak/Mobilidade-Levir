import { test } from "node:test";
import assert from "node:assert/strict";
import { createTransport } from "../packages/client/transport.mjs";
import { createSecureStorage } from "../packages/client/secure-storage.mjs";
import { readConfig } from "../apps/api/config.mjs";
import { createApp } from "../apps/api/server.mjs";
import { requestPhoneLink } from "../packages/client/phone-link.mjs";

test("adaptador envia somente argumentos de domínio para os RPCs", async () => {
  const calls = [];
  const client = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return {
        data: {
          driver_id: "driver",
          net_cents: 123,
          history: [{ created_at: "now" }],
        },
        error: null,
      };
    },
  };
  const request = createTransport(client);
  const value = await request("/rides/ride-id/accept", "POST", {
    driverId: "forged",
  });
  assert.deepEqual(calls[0], {
    name: "accept_ride",
    args: { p_ride_id: "ride-id" },
  });
  assert.equal(value.netCents, 123);
  assert.equal(value.history[0].createdAt, "now");
  await request("/drivers/driver-id/approval", "PATCH", {
    approved: true,
    role: "admin",
  });
  assert.deepEqual(calls[1], {
    name: "approve_driver",
    args: { p_driver_id: "driver-id", p_approved: true },
  });
  await request("/profile", "PATCH", {
    name: "Ana",
    phone: "+55 (11) 99999-9999",
    role: "admin",
    approved: true,
  });
  assert.deepEqual(calls[2], {
    name: "update_profile",
    args: { p_name: "Ana", p_phone: "5511999999999" },
  });
  await assert.rejects(request("/unknown", "POST"), /indisponível/);
});
test("adaptador preserva erros de autorização e conflitos", async () => {
  for (const [code, status] of [
    ["42501", 403],
    ["23505", 409],
    ["22023", 400],
  ]) {
    const request = createTransport({
      rpc: async () => ({ data: null, error: { message: "Rejeitado", code } }),
    });
    await assert.rejects(
      request("/state"),
      (error) => error.status === status && error.code === code,
    );
  }
});
test("configuração rejeita chaves secretas, produção demo e parâmetros incompletos", () => {
  assert.deepEqual(readConfig({}), {
    backend: "demo",
    phoneAuthEnabled: false,
    maps: { enabled: false, browserKey: "", mapId: "DEMO_MAP_ID",keyMode:'demo' },
  });
  assert.throws(() => readConfig({ NODE_ENV: "production" }), /Produção/);
  assert.throws(() => readConfig({ APP_BACKEND: "supabase" }), /SUPABASE_URL/);
  const env = {
    APP_BACKEND: "supabase",
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_example",
  };
  assert.equal(readConfig(env).backend, "supabase");
  assert.throws(
    () => readConfig({ ...env, SUPABASE_PUBLISHABLE_KEY: "sb_secret_example" }),
    /secretas/,
  );
  const legacy = (role) =>
    `header.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.signature`;
  assert.throws(
    () =>
      readConfig({ ...env, SUPABASE_PUBLISHABLE_KEY: legacy("service_role") }),
    /secretas/,
  );
  assert.equal(
    readConfig({ ...env, SUPABASE_PUBLISHABLE_KEY: legacy("anon") }).backend,
    "supabase",
  );
});
test("modo Supabase desativa login de demonstração e API local", async (t) => {
  const config = readConfig({
    APP_BACKEND: "supabase",
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_example",
  });
  const server = createApp({ config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(
    () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  );
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.deepEqual(await (await fetch(`${base}/api/config`)).json(), config);
  assert.equal(
    (await fetch(`${base}/api/auth/login`, { method: "POST" })).status,
    410,
  );
  assert.equal((await fetch(`${base}/api/state`)).status, 410);
});
test("armazenamento seguro suporta tokens grandes, sobrescrita e remoção", async () => {
  const values = new Map();
  const store = {
    getItemAsync: async (k) => values.get(k) ?? null,
    setItemAsync: async (k, v) => {
      assert.ok(Buffer.byteLength(v) <= 2000);
      values.set(k, v);
    },
    deleteItemAsync: async (k) => {
      values.delete(k);
    },
  };
  const storage = createSecureStorage(store);
  const token = "á🔒".repeat(3000);
  await storage.setItem("session", token);
  assert.equal(await storage.getItem("session"), token);
  await storage.setItem("session", "next");
  assert.equal(values.size, 2);
  assert.equal(await storage.getItem("session"), "next");
  await Promise.all([
    storage.setItem("session", "a"),
    storage.setItem("session", "b"),
  ]);
  assert.equal(await storage.getItem("session"), "b");
  await storage.removeItem("session");
  assert.equal(values.size, 0);
  assert.equal(await storage.getItem("session"), null);
});
test("falha de escrita não substitui a sessão válida", async () => {
  const values = new Map();
  let fail = false;
  const storage = createSecureStorage({
    getItemAsync: async (k) => values.get(k) ?? null,
    setItemAsync: async (k, v) => {
      if (fail && v === "broken") throw new Error("Falha simulada");
      values.set(k, v);
    },
    deleteItemAsync: async (k) => {
      values.delete(k);
    },
  });
  await storage.setItem("session", "valid");
  fail = true;
  await assert.rejects(storage.setItem("session", "broken"), /Falha simulada/);
  assert.equal(await storage.getItem("session"), "valid");
});
test("vinculação de telefone não contorna a troca segura de número", async () => {
  let phone;
  let calls = 0;
  const client = {
    auth: {
      getUser: async () => ({ data: { user: { phone } }, error: null }),
      updateUser: async () => {
        calls++;
        return { error: null };
      },
    },
  };
  assert.equal(await requestPhoneLink(client, "+5511999999999"), true);
  assert.equal(calls, 1);
  phone = "5511999999999";
  assert.equal(await requestPhoneLink(client, "+5511999999999"), false);
  assert.equal(calls, 1);
  await assert.rejects(
    requestPhoneLink(client, "+5511888888888"),
    /troca de número/,
  );
  assert.equal(calls, 1);
});
