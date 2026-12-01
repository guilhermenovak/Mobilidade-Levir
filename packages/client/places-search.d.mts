export type PlaceResult = {
  id?: string;
  label: string;
  lat: number;
  lng: number;
};
export function createPlacesSearch(options: {
  apiKey: string;
  fetcher?: typeof fetch;
}): (
  input: string,
  options?: { signal?: AbortSignal },
) => Promise<PlaceResult[]>;
