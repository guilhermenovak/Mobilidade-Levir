import { useEffect, useMemo, useRef, useState } from "react";
import { Linking, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import type { WebViewNavigation } from "react-native-webview";
import {
  createMapHtml,
  mapPoints,
  parseMapMessage,
  serializeScript,
} from "../../../../packages/client/mobile-map.mjs";
import type { Person, Place } from "../lib/session";
import { mapsEnabled, mapsKey, mapsId } from "../lib/maps";
import { styles } from "./ui";
import { decodePolyline } from "../../../../packages/client/routes.mjs";

export function TripMap({
  origin,
  destination,
  drivers,
  encodedPolyline,
  fullScreen=false,
  bottomInset=0,
}: {
  origin?: Place | null;
  destination?: Place | null;
  drivers: Person[];
  encodedPolyline?: string | null;
  fullScreen?: boolean;
  bottomInset?: number;
}) {
  const web = useRef<WebView<object>>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const resizeTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{if(resizeTimer.current)clearTimeout(resizeTimer.current);},[]);
  const points = JSON.stringify(mapPoints({ origin, destination, drivers }));
  const latest = useRef(points);
  const route = JSON.stringify(decodePolyline(encodedPolyline));
  const latestRoute = useRef(route);
  const source = useMemo(
    () => ({
      html: createMapHtml({ apiKey: mapsKey, mapId: mapsId }),
      baseUrl: "https://localhost/",
    }),
    [],
  );
  useEffect(() => {
    latest.current = points;
    if (ready)
      web.current?.injectJavaScript(
        `window.updateMapPoints(${serializeScript(JSON.parse(points))});true;`,
      );
  }, [points, ready]);
  useEffect(() => {
    latestRoute.current = route;
    if (ready) web.current?.injectJavaScript(`window.updateMapRoute(${serializeScript(JSON.parse(route))});true;`);
  }, [route, ready]);
  useEffect(()=>{
    if(ready) web.current?.injectJavaScript(`window.updateMapPadding(${fullScreen?Math.max(0,bottomInset):0});true;`);
  },[fullScreen,bottomInset,ready]);
  useEffect(() => {
    if (!mapsEnabled || ready || error) return;
    const timer = setTimeout(
      () =>
        setError(
          "O mapa demorou para responder. Verifique sua conexão e reabra esta tela.",
        ),
      25000,
    );
    return () => clearTimeout(timer);
  }, [ready, error]);
  function navigation(request: WebViewNavigation) {
    if (
      request.url === "about:blank" ||
      request.url.startsWith("https://localhost/")
    )
      return true;
    try {
      const url = new URL(request.url);
      if (
        url.protocol === "https:" &&
        (url.hostname === "google.com" ||
          url.hostname.endsWith(".google.com") ||
          url.hostname === "google.com.br" ||
          url.hostname.endsWith(".google.com.br"))
      ) {
        void Linking.openURL(url.toString()).catch(() => {});
      }
    } catch {}
    return false;
  }
  if (!mapsEnabled)
    return (
      <View style={styles.card}>
        <Text style={styles.h2}>Mapa aguardando configuração</Text>
        <Text style={styles.muted}>
          Você pode testar o fluxo com os locais predefinidos enquanto a chave
          de mapas é configurada.
        </Text>
      </View>
    );
  return (
    <View style={fullScreen?{position:'absolute',inset:0}:{marginTop:20}}>
      <View
        onLayout={()=>{
          if(!fullScreen||!ready)return;
          if(resizeTimer.current)clearTimeout(resizeTimer.current);
          resizeTimer.current=setTimeout(()=>web.current?.injectJavaScript(`window.updateMapPadding(${Math.max(0,bottomInset)});true;`),120);
        }}
        style={{
          ...(fullScreen?{flex:1}:{height:300}),
          borderRadius: fullScreen?0:14,
          overflow: "hidden",
          backgroundColor: "#eef3e8",
        }}
      >
        <WebView<object>
          ref={web}
          source={source}
          javaScriptEnabled
          originWhitelist={["*"]}
          onShouldStartLoadWithRequest={navigation}
          mixedContentMode="never"
          allowFileAccess={false}
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          geolocationEnabled={false}
          sharedCookiesEnabled={false}
          thirdPartyCookiesEnabled={false}
          setSupportMultipleWindows={false}
          scrollEnabled={false}
          onMessage={(event) => {
            const message = parseMapMessage(event.nativeEvent.data);
            if (message?.type === "ready") {
              setReady(true);
              web.current?.injectJavaScript(
                `window.updateMapPoints(${serializeScript(JSON.parse(latest.current))});window.updateMapRoute(${serializeScript(JSON.parse(latestRoute.current))});true;`,
              );
            } else if (message?.type === "error") setError(message.message);
          }}
          onError={() =>
            setError("Não foi possível abrir o mapa. Verifique sua conexão.")
          }
        />
        {(!ready || error) && (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: "#eef3e8",
              alignItems: "center",
              justifyContent: "center",
              padding: 25,
            }}
          >
            <Text style={error ? styles.error : styles.muted}>
              {error || "Carregando mapa…"}
            </Text>
          </View>
        )}
      </View>
      {!fullScreen&&<Text style={[styles.muted, { fontSize: 10, marginTop: 8 }]}>
        A: origem · B: destino · M: motorista. {encodedPolyline ? 'Trajeto de carro pelas ruas.' : 'Selecione um trajeto.'}
      </Text>}
    </View>
  );
}
