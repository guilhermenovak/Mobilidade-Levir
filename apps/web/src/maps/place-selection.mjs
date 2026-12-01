import { normalizePlace } from "./points.mjs";

/** Impede que uma busca anterior sobrescreva o endereço que o usuário está editando. */
export function createPlaceSelection({ onChange, onBusy, onError }) {
  let version = 0;
  let disposed = false;
  function clear() {
    if (disposed) return;
    version++;
    onChange(null);
    onBusy(false);
    onError("");
  }
  async function select(source) {
    if (disposed) return;
    const current = ++version;
    onChange(null);
    onBusy(true);
    onError("");
    try {
      const place = typeof source?.toPlace==='function'?source.toPlace():source;
      await place.fetchFields({ fields: ["formattedAddress", "location"] });
      if (!disposed && current === version) onChange(normalizePlace(place));
    } catch {
      if (!disposed && current === version)
        onError(
          "Não foi possível confirmar esse endereço. Selecione novamente.",
        );
    } finally {
      if (!disposed && current === version) onBusy(false);
    }
  }
  return {
    clear,
    select,
    dispose() {
      disposed = true;
      version++;
    },
  };
}
