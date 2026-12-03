import { GooglePlacesError } from "./google-places";

type Component = { long_name?: string; types?: string[] };
type GeocodingResult = { address_components?: Component[] };

const localityTypes = ["locality", "sublocality", "neighborhood", "administrative_area_level_3", "administrative_area_level_2"];

export async function reverseGeocodeLocality(latitude: number, longitude: number, language: "ar" | "en", fetcher: typeof fetch = fetch): Promise<string | null> {
  const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!key) throw new GooglePlacesError("Google location lookup is not configured.", 503);

  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("latlng", `${latitude},${longitude}`);
  url.searchParams.set("language", language);
  url.searchParams.set("key", key);
  const response = await fetcher(url, { signal: AbortSignal.timeout(6000), cache: "no-store" });
  if (!response.ok) throw new GooglePlacesError("Google location lookup is unavailable.");
  const payload = await response.json() as { status?: string; results?: GeocodingResult[] };
  if (payload.status === "ZERO_RESULTS") return null;
  if (payload.status !== "OK") throw new GooglePlacesError("Google location lookup is unavailable.");

  // Prefer a named town over a street, plus code, or broad province.
  for (const type of localityTypes) {
    for (const result of payload.results ?? []) {
      const component = result.address_components?.find((part) => part.types?.includes(type) && part.long_name?.trim());
      if (component?.long_name) return component.long_name.trim();
    }
  }
  return null;
}
