import { readConfig } from '../apps/api/config.mjs';
import { routesRequest, decodePolyline } from '../packages/client/routes.mjs';
const {maps} = readConfig();
if (maps.keyMode !== 'demo') throw new Error('Diagnóstico limitado à Demo Key de testes.');
const response = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
  method:'POST', headers:{'Content-Type':'application/json','X-Goog-Api-Key':maps.browserKey,
    'X-Goog-FieldMask':'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline'},
  body:JSON.stringify(routesRequest({lat:-23.5505,lng:-46.6333},{lat:-23.5614,lng:-46.6559})),
  signal:AbortSignal.timeout(15000),
});
const body = await response.json();
if (!response.ok) throw new Error(`Compute Routes recusou o diagnóstico: HTTP ${response.status} (${body.error?.status || 'erro'}).`);
const route = body.routes?.[0];
if (!route || decodePolyline(route.polyline?.encodedPolyline).length < 2) throw new Error('Rota indisponível ou geometria inválida.');
console.log(JSON.stringify({status:response.status,mode:maps.keyMode,distanceMeters:route.distanceMeters,duration:route.duration,routePoints:decodePolyline(route.polyline.encodedPolyline).length}));
