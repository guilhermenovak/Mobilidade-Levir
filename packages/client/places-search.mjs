import { validPoint } from "./geo.mjs";
export function createPlacesSearch({ apiKey, fetcher = globalThis.fetch }) {
  return async function search(input, { signal } = {}) {
    const text = typeof input === "string" ? input.trim() : "";
    if (text.length < 3 || text.length > 160)
      throw new Error(
        "Digite entre 3 e 160 caracteres para buscar o endereço.",
      );
    if (!apiKey)
      throw new Error(
        "A chave de mapas ainda não foi configurada neste aplicativo.",
      );
    const controller = new AbortController();
    let timedOut = false;
    const cancel = () => controller.abort();
    if (signal?.aborted) cancel();
    else signal?.addEventListener("abort", cancel, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);
    try {
      const response = await fetcher(
        "https://places.googleapis.com/v1/places:searchText",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask":
              "places.id,places.formattedAddress,places.location",
          },
          body: JSON.stringify({
            textQuery: text,
            languageCode: "pt-BR",
            regionCode: "BR",
            pageSize: 5,
          }),
          signal: controller.signal,
        },
      );
      const body = await response.json();
      if (!response.ok) {
        if (response.status === 429)
          throw new Error(
            "Limite de consultas de teste atingido. Tente novamente após a renovação da cota.",
          );
        if (response.status === 401 || response.status === 403)
          throw new Error(
            "A busca não foi autorizada. Verifique a chave de mapas e os serviços disponíveis.",
          );
        throw new Error("Não foi possível buscar o endereço. Tente novamente.");
      }
      return (body.places || []).flatMap((place) => {
        const point = {
          lat: place.location?.latitude,
          lng: place.location?.longitude,
        };
        if (
          !validPoint(point) ||
          typeof place.formattedAddress !== "string" ||
          !place.formattedAddress.trim()
        )
          return [];
        return [
          {
            ...point,
            label: place.formattedAddress.trim().slice(0, 160),
            id: place.id,
          },
        ];
      });
    } catch (error) {
      if (timedOut)
        throw new Error(
          "A busca demorou para responder. Verifique sua conexão e tente novamente.",
        );
      throw error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  };
}
