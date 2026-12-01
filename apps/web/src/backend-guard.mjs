function identity(config) {
  if (!config || !["demo", "supabase"].includes(config.backend))
    throw new Error("Configuração do ambiente inválida. Recarregue a página.");
  return JSON.stringify([
    config.backend,
    config.supabaseUrl || "",
    config.supabasePublishableKey || "",
    !!config.phoneAuthEnabled,
    config.maps?.enabled || false,
    config.maps?.browserKey || "",
    config.maps?.mapId || "",
    config.maps?.keyMode || 'demo',
  ]);
}

// Uma aba aberta antes da troca de ambiente não deve enviar credenciais ao backend antigo.
export function createBackendGuard(initialConfig, readConfig, onChange) {
  const expected = identity(initialConfig);
  let pending;
  let changed = false;
  return async function verify() {
    if (changed) return false;
    if (!pending) {
      pending = Promise.resolve()
        .then(readConfig)
        .then((config) => {
          if (identity(config) === expected) return true;
          changed = true;
          onChange();
          return false;
        })
        .finally(() => {
          pending = undefined;
        });
    }
    return pending;
  };
}
