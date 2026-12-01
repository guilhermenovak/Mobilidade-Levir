import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validPoint,
  normalizePlace,
  nearbyPoints,
  buildMapPoints,
  getDevicePoint,
} from "../apps/web/src/maps/points.mjs";
import { createPlaceSelection } from "../apps/web/src/maps/place-selection.mjs";
import { readConfig } from "../apps/api/config.mjs";
import { createBackendGuard } from "../apps/web/src/backend-guard.mjs";
import { autocompleteClass } from '../apps/web/src/maps/autocomplete-mode.mjs';

test("mapa ignora GPS ausente ou inválido e inclui todas as viagens", () => {
  const points = buildMapPoints({
    drivers: [
      { id: "a", lat: null, lng: null },
      { id: "b", lat: 0, lng: 0 },
      { id: "c", lat: 100, lng: 1 },
    ],
    rides: [
      {
        id: "r",
        origin: { lat: -23, lng: -46, label: "Origem" },
        destination: { lat: -24, lng: -47, label: "Destino" },
      },
    ],
  });
  assert.equal(points.length, 3);
  assert.ok(points.some((p) => p.id === "driver-b"));
  assert.ok(points.some((p) => p.type === "origin"));
  assert.ok(points.some((p) => p.type === "destination"));
  assert.equal(validPoint({ lat: "-23", lng: -46 }), false);
  assert.deepEqual(
    buildMapPoints({
      drivers: [
        { id: "x", lat: 1, lng: 2 },
        { id: "y", lat: 3, lng: 4 },
      ],
    }),
    buildMapPoints({
      drivers: [
        { id: "y", lat: 3, lng: 4 },
        { id: "x", lat: 1, lng: 2 },
      ],
    }),
  );
});
test("endereços precisam de coordenadas reais e destinos distintos", () => {
  const place = {
    formattedAddress: "  Rua de teste  ",
    location: { lat: () => -23.55, lng: () => -46.63 },
  };
  assert.deepEqual(normalizePlace(place), {
    label: "Rua de teste",
    lat: -23.55,
    lng: -46.63,
  });
  assert.throws(
    () => normalizePlace({ formattedAddress: "Sem GPS" }),
    /localização válida/,
  );
  assert.equal(nearbyPoints({ lat: 0, lng: 0 }, { lat: 0, lng: 0.0001 }), true);
  assert.equal(nearbyPoints({ lat: 0, lng: 0 }, { lat: 0, lng: 0.01 }), false);
});
test("seleção antiga não sobrescreve uma nova busca nem a tela desmontada", async () => {
  let release;
  const first = new Promise((resolve) => {
    release = resolve;
  });
  const changes = [];
  const selection = createPlaceSelection({
    onChange: (p) => changes.push(p),
    onBusy: () => {},
    onError: (e) => assert.equal(e, ""),
  });
  const old = selection.select({
    toPlace: () => ({
      fetchFields: () => first,
      formattedAddress: "Antigo",
      location: { lat: () => 1, lng: () => 2 },
    }),
  });
  await selection.select({
    toPlace: () => ({
      fetchFields: async () => {},
      formattedAddress: "Novo",
      location: { lat: () => 3, lng: () => 4 },
    }),
  });
  release();
  await old;
  assert.equal(changes.at(-1).label, "Novo");
  selection.clear();
  assert.equal(changes.at(-1), null);
  selection.dispose();
  await selection.select({
    toPlace: () => assert.fail("Não deve consultar após desmontagem"),
  });
});
test("falha ao resolver endereço mantém a seleção inválida", async () => {
  let selected = "previous";
  let message = "";
  let busy;
  const selection = createPlaceSelection({
    onChange: (p) => {
      selected = p;
    },
    onBusy: (b) => {
      busy = b;
    },
    onError: (e) => {
      message = e;
    },
  });
  await selection.select({
    toPlace: () => ({
      fetchFields: async () => {
        throw new Error("offline");
      },
    }),
  });
  assert.equal(selected, null);
  assert.equal(busy, false);
  assert.match(message, /confirmar/);
});
test("GPS é solicitado explicitamente, com timeout e erro de permissão claro", async () => {
  const point = await getDevicePoint({
    getCurrentPosition(success, _failure, options) {
      assert.equal(options.timeout, 15000);
      success({ coords: { latitude: 0, longitude: 0, accuracy: 20 } });
    },
  });
  assert.deepEqual(point, {
    lat: 0,
    lng: 0,
    label: "Minha localização",
    accuracy: 20,
  });
  await assert.rejects(getDevicePoint(null), /GPS não disponível/);
  await assert.rejects(
    getDevicePoint({
      getCurrentPosition(_s, f) {
        f({ code: 1 });
      },
    }),
    /Permita/,
  );
});
test("configuração publica apenas a chave de navegador e detecta ativação dos mapas", async () => {
  const initial = readConfig({
    GOOGLE_MAPS_SERVER_KEY: "private-never-publish",
  });
  assert.equal(initial.maps.enabled, false);
  assert.ok(!JSON.stringify(initial).includes("private-never-publish"));
  const next = readConfig({
    GOOGLE_MAPS_BROWSER_KEY: "browser-test",
    GOOGLE_MAPS_MAP_ID: "map-test",
  });
  assert.deepEqual(next.maps, {
    enabled: true,
    browserKey: "browser-test",
    mapId: "map-test",
    keyMode:'demo',
  });
  let reloaded = false;
  const verify = createBackendGuard(
    initial,
    async () => next,
    () => {
      reloaded = true;
    },
  );
  assert.equal(await verify(), false);
  assert.ok(reloaded);
});

test('modo gratuito usa UI Kit básico e nunca cai no widget padrão automaticamente',()=>{
  class Basic{}class Standard{}
  assert.equal(autocompleteClass({BasicPlaceAutocompleteElement:Basic,PlaceAutocompleteElement:Standard},'demo'),Basic);
  assert.equal(autocompleteClass({PlaceAutocompleteElement:Standard},'standard'),Standard);
  assert.throws(()=>autocompleteClass({PlaceAutocompleteElement:Standard},'demo'),/não está disponível/);
});
test('seleção básica resolve os dados do Place diretamente',async()=>{
  let selected;let requested;
  const selection=createPlaceSelection({onChange:point=>{selected=point;},onBusy:()=>{},onError:message=>assert.equal(message,'')});
  await selection.select({location:{lat:()=>-23.55,lng:()=>-46.63},formattedAddress:'Endereço de teste',fetchFields:async options=>{requested=options.fields;}});
  assert.deepEqual(requested,['formattedAddress','location']);assert.equal(selected.label,'Endereço de teste');
});
test('chave de demonstração não é aceita em configuração de produção',()=>{
  const env={APP_BACKEND:'supabase',SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_example',GOOGLE_MAPS_BROWSER_KEY:'example-key',NODE_ENV:'production'};
  assert.throws(()=>readConfig({...env,GOOGLE_MAPS_KEY_MODE:'demo'}),/exclusiva para testes/);
  assert.equal(readConfig({...env,GOOGLE_MAPS_KEY_MODE:'standard'}).maps.keyMode,'standard');
  assert.throws(()=>readConfig({GOOGLE_MAPS_KEY_MODE:'invalid'}),/demo ou standard/);
});
