import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { mapsConfig } from "../auth";
import { googleLibrary } from "./google";
import { buildMapPoints } from "./points.mjs";
import { decodePolyline } from "../../../../packages/client/routes.mjs";
import {createMarkerAnimator} from '../../../../packages/client/marker-animation.mjs';

export function GoogleCityMap(props) {
  const host = useRef(null);
  const context = useRef(null);
  const markers = useRef(new Map());
  const framed = useRef("");
  const routeLine = useRef(null);
  const animation = useRef(null);
  const encodedPolyline = props.encodedPolyline || "";
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const serialized = JSON.stringify(buildMapPoints(props));
  useEffect(() => {
    let alive = true;
    const node = host.current;
    const currentMarkers = markers.current;
    animation.current=createMarkerAnimator();
    const authError = () => {
      if (alive)
        setError(
          "Não foi possível autorizar o Google Maps. Confira a chave, as APIs e os sites permitidos no Google Cloud.",
        );
    };
    window.addEventListener("mobilidade-maps-error", authError);
    Promise.all([
      googleLibrary("maps"),
      googleLibrary("marker"),
      googleLibrary("core"),
    ])
      .then(([maps, marker, core]) => {
        if (!alive) return;
        const map = new maps.Map(node, {
          center: { lat: -23.5505, lng: -46.6333 },
          zoom: 12,
          mapId: mapsConfig.mapId,
          disableDefaultUI: false,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          gestureHandling: "cooperative",
        });
        context.current = {
          map,
          AdvancedMarkerElement: marker.AdvancedMarkerElement,
          LatLngBounds: core.LatLngBounds,
          Polyline: maps.Polyline,
        };
        setReady(true);
      })
      .catch((err) => {
        if (alive) setError(err.message);
      });
    return () => {
      alive = false;
      window.removeEventListener("mobilidade-maps-error", authError);
      for (const marker of currentMarkers.values()) marker.map = null;
      currentMarkers.clear();
      animation.current?.stop();
      routeLine.current?.setMap(null);
      context.current = null;
      node?.replaceChildren();
    };
  }, []);
  useEffect(() => {
    if (!ready || !context.current) return;
    const { map, AdvancedMarkerElement, LatLngBounds } = context.current;
    const points = JSON.parse(serialized),
      ids = new Set(points.map((point) => point.id));
    for (const [id, marker] of markers.current)
      if (!ids.has(id)) {
        animation.current?.cancel(marker);
        marker.map = null;
        markers.current.delete(id);
      }
    for (const point of points) {
      let marker = markers.current.get(point.id);
      if (!marker) {
        const pin = document.createElement("div");
        pin.className = `google-marker ${point.type}`;
        pin.textContent =
          point.type === "driver" ? "🚘" : point.type === "origin" ? "A" : "B";
        marker = new AdvancedMarkerElement({
          map,
          position: point.position,
          title: point.label,
          content: pin,
        });
        markers.current.set(point.id, marker);
      } else {
        animation.current?.move(marker,point.position,point.type==='driver');
        marker.title = point.label;
      }
    }
    // Mantém o zoom escolhido ao receber somente atualizações do GPS dos mesmos motoristas.
    const frame = JSON.stringify(
      points.map((point) =>
        point.type === "driver" ? point.id : [point.id, point.position],
      ),
    );
    if (points.length && frame !== framed.current) {
      framed.current = frame;
      if (points.length === 1) {
        map.setCenter(points[0].position);
        map.setZoom(15);
      } else {
        const bounds = new LatLngBounds();
        points.forEach((point) => bounds.extend(point.position));
        decodePolyline(encodedPolyline).forEach(point => bounds.extend(point));
        map.fitBounds(bounds, 45);
      }
    }
  }, [ready, serialized, encodedPolyline]);
  useEffect(() => {
    routeLine.current?.setMap(null);
    routeLine.current = null;
    if (!ready || !context.current) return;
    const path = decodePolyline(encodedPolyline);
    if (!path.length) return;
    const { map, Polyline, LatLngBounds } = context.current;
    routeLine.current = new Polyline({ map, path, strokeColor: "#22734f", strokeWeight: 5, strokeOpacity: 0.9, clickable: false });
    const bounds = new LatLngBounds();
    path.forEach(point => bounds.extend(point));
    map.fitBounds(bounds, 45);
    return () => { routeLine.current?.setMap(null); };
  }, [ready, encodedPolyline]);
  return (
    <div className="city-map google-city-map">
      <div
        ref={host}
        className="google-map-canvas"
        aria-label="Mapa com origem, destino e posições informadas pelos motoristas"
        style={error ? { visibility: "hidden" } : undefined}
      />
      {error ? (
        <div className="google-map-status" role="alert">
          <MapPin size={26} />
          <strong>Mapa indisponível</strong>
          <p>{error}</p>
          <button className="secondary" onClick={() => location.reload()}>
            Tentar novamente
          </button>
        </div>
      ) : !ready ? (
        <div className="google-map-status" role="status">
          Carregando mapa…
        </div>
      ) : (
        <span className="map-scale">
          A: origem · B: destino · {encodedPolyline ? 'Trajeto de carro pelas ruas' : 'Selecione um trajeto'}
        </span>
      )}
    </div>
  );
}
