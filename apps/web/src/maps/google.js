import { setOptions, importLibrary } from "@googlemaps/js-api-loader";
import { mapsConfig } from "../auth";
let initialized = false;
export async function googleLibrary(name) {
  if (!mapsConfig.enabled || !mapsConfig.browserKey)
    throw new Error("Google Maps ainda não configurado.");
  if (!initialized) {
    setOptions({
      key: mapsConfig.browserKey,
      v: "weekly",
      language: "pt-BR",
      region: "BR",
    });
    const previous = window.gm_authFailure;
    window.gm_authFailure = () => {
      window.dispatchEvent(new Event("mobilidade-maps-error"));
      if (previous) previous();
    };
    initialized = true;
  }
  let timer;
  try {
    return await Promise.race([
      importLibrary(name),
      new Promise((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                "O mapa demorou para responder. Verifique sua conexão e tente novamente.",
              ),
            ),
          20000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
