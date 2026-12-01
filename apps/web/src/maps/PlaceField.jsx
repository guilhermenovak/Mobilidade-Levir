import { useEffect, useId, useRef, useState } from "react";
import { googleLibrary } from "./google";
import { createPlaceSelection } from "./place-selection.mjs";
import { mapsConfig } from '../auth';
import { autocompleteClass } from './autocomplete-mode.mjs';

export function PlaceField({ label, value, onChange, disabled = false }) {
  if(value)return <div className="field place-field"><span>{label}</span><div className="confirmed-place"><strong>{value.label}</strong><button className="text-button" disabled={disabled} onClick={()=>onChange(null)} aria-label={`Alterar ${label.toLowerCase()}`}>Alterar</button></div></div>;
  return <PlaceSearch label={label} onChange={onChange} disabled={disabled}/>;
}
function PlaceSearch({label,onChange,disabled}){
  const id = useId();
  const host = useRef(null);
  const widget = useRef(null);
  const callbacks = useRef({ onChange });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [resolving, setResolving] = useState(false);
  useEffect(() => {
    callbacks.current = { onChange };
  }, [onChange]);
  useEffect(() => {
    let alive = true;
    const node = host.current;
    let autocomplete;
    const selection = createPlaceSelection({
      onChange: (point) => callbacks.current.onChange(point),
      onBusy: setResolving,
      onError: setError,
    });
    function input() {
      selection.clear();
    }
    function denied() {
      selection.clear();
      setError(
        mapsConfig.keyMode==='demo'?'Busca indisponível. Confira a Demo Key; uma cota atingida pausa o acesso até a renovação do limite.':'Busca indisponível. Confira a ativação da Places API (New), a chave e as restrições de site.',
      );
    }
    function select(event) {
      void selection.select(event.place || event.placePrediction);
    }
    googleLibrary("places")
      .then((library) => {
        if (!alive) return;
        const Widget=autocompleteClass(library,mapsConfig.keyMode);
        autocomplete = new Widget({
          includedRegionCodes: ["br"],
          requestedLanguage: "pt-BR",
          requestedRegion: "br",
        });
        autocomplete.id = id;
        autocomplete.placeholder = "Digite e selecione um endereço";
        autocomplete.setAttribute("aria-label", label);
        autocomplete.addEventListener("gmp-select", select);
        autocomplete.addEventListener("gmp-error", denied);
        autocomplete.addEventListener("input", input);
        node.replaceChildren(autocomplete);
        widget.current = autocomplete;
        setReady(true);
      })
      .catch((err) => {
        if (alive) setError(err.message);
      });
    return () => {
      alive = false;
      selection.dispose();
      autocomplete?.removeEventListener("gmp-select", select);
      autocomplete?.removeEventListener("gmp-error", denied);
      autocomplete?.removeEventListener("input", input);
      node?.replaceChildren();
      widget.current = null;
    };
  }, [id, label]);
  useEffect(() => {
    if (widget.current) {
      widget.current.disabled = disabled;
    }
  }, [ready, disabled]);
  return (
    <div className="field place-field">
      <label htmlFor={id}>{label}</label>
      <div ref={host} className="place-widget-host" />
      {!ready && !error && (
        <input
          disabled
          placeholder="Carregando busca de endereços…"
          aria-label={label}
        />
      )}{" "}
      {resolving && <small role="status">Confirmando endereço…</small>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
