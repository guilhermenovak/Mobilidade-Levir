/** Adaptador para SecureStore. Chunks curtos evitam limites por valor no Keychain. */
export function createSecureStorage(store) {
  let pending = Promise.resolve();
  const run = (operation) => {
    const result = pending.then(operation);
    pending = result.catch(() => {});
    return result;
  };
  async function manifest(key) {
    const value = await store.getItemAsync(key);
    return value ? JSON.parse(value) : null;
  }
  const partKey = (key, version, index) => `${key}_${version}_${index}`;
  async function clearParts(key, entry) {
    if (entry)
      for (let i = 0; i < entry.count; i++)
        await store.deleteItemAsync(partKey(key, entry.version, i));
  }
  return {
    getItem: (key) =>
      run(async () => {
        const entry = await manifest(key);
        if (!entry) return null;
        let value = "";
        for (let i = 0; i < entry.count; i++) {
          const part = await store.getItemAsync(partKey(key, entry.version, i));
          if (part === null) {
            await store.deleteItemAsync(key);
            await clearParts(key, entry);
            return null;
          }
          value += part;
        }
        return value;
      }),
    setItem: (key, value) =>
      run(async () => {
        const previous = await manifest(key);
        const version = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
        const count = Math.ceil(value.length / 500);
        try {
          for (let i = 0; i < count; i++)
            await store.setItemAsync(
              partKey(key, version, i),
              value.slice(i * 500, (i + 1) * 500),
            );
          await store.setItemAsync(key, JSON.stringify({ version, count }));
        } catch (error) {
          await clearParts(key, { version, count });
          throw error;
        }
        await clearParts(key, previous);
      }),
    removeItem: (key) =>
      run(async () => {
        const previous = await manifest(key);
        await store.deleteItemAsync(key);
        await clearParts(key, previous);
      }),
  };
}
