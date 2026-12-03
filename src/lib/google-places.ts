export type PlaceSuggestion = { id: string; name: string; address: string };
export type PlaceLocation = { latitude: number; longitude: number };

export class GooglePlacesError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

function key() {
  const value = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!value) throw new GooglePlacesError("Google place search is not configured.", 503);
  return value;
}

async function googleResponse(response: Response): Promise<unknown> {
  if (!response.ok) {
    throw new GooglePlacesError(response.status === 429 ? "Place search is temporarily busy." : "Google place search is unavailable.", response.status === 429 ? 429 : 502);
  }
  return response.json();
}

export async function autocompletePlaces(input: string, sessionToken: string, center: PlaceLocation, language: "ar" | "en", fetcher: typeof fetch = fetch): Promise<PlaceSuggestion[]> {
  const response = await fetcher("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key() },
    body: JSON.stringify({
      input,
      sessionToken,
      languageCode: language,
      locationBias: { circle: { center, radius: 50000 } },
    }),
    signal: AbortSignal.timeout(6000),
    cache: "no-store",
  });
  const payload = await googleResponse(response) as {
    suggestions?: { placePrediction?: { placeId?: string; structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } }; text?: { text?: string } } }[];
  };
  return (payload.suggestions ?? []).flatMap(({ placePrediction }) => {
    if (!placePrediction?.placeId || !placePrediction.text?.text) return [];
    return [{
      id: placePrediction.placeId,
      name: placePrediction.structuredFormat?.mainText?.text ?? placePrediction.text.text,
      address: placePrediction.structuredFormat?.secondaryText?.text ?? "",
    }];
  }).slice(0, 5);
}

export async function getPlaceLocation(placeId: string, sessionToken: string, fetcher: typeof fetch = fetch): Promise<PlaceLocation> {
  const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
  url.searchParams.set("sessionToken", sessionToken);
  const response = await fetcher(url, {
    headers: { "X-Goog-Api-Key": key(), "X-Goog-FieldMask": "location" },
    signal: AbortSignal.timeout(6000),
    cache: "no-store",
  });
  const payload = await googleResponse(response) as { location?: PlaceLocation };
  const location = payload.location;
  if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude) ||
    Math.abs(location.latitude) > 90 || Math.abs(location.longitude) > 180) {
    throw new GooglePlacesError("This place has no map location.", 404);
  }
  return location;
}
