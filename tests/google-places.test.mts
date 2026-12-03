import assert from "node:assert/strict";
import { test } from "node:test";
import { autocompletePlaces, getPlaceLocation, GooglePlacesError } from "../src/lib/google-places";

process.env.GOOGLE_PLACES_API_KEY = "test-key";

test("autocomplete uses a server-only key, map bias, and an existing session", async () => {
  const fetcher = async (url: RequestInfo | URL, options?: RequestInit) => {
    assert.equal(url, "https://places.googleapis.com/v1/places:autocomplete");
    assert.equal(new Headers(options?.headers).get("X-Goog-Api-Key"), "test-key");
    assert.deepEqual(JSON.parse(String(options?.body)), {
      input: "Damascus", sessionToken: "session", languageCode: "en",
      locationBias: { circle: { center: { latitude: 33.5, longitude: 36.3 }, radius: 50000 } },
    });
    return Response.json({ suggestions: [
      { placePrediction: { placeId: "place-1", text: { text: "Damascus, Syria" }, structuredFormat: { mainText: { text: "Damascus" }, secondaryText: { text: "Syria" } } } },
      { queryPrediction: { text: { text: "Damascus" } } },
    ] });
  };
  assert.deepEqual(await autocompletePlaces("Damascus", "session", { latitude: 33.5, longitude: 36.3 }, "en", fetcher as typeof fetch),
    [{ id: "place-1", name: "Damascus", address: "Syria" }]);
});

test("details requests only coordinates and rejects missing locations", async () => {
  const fetcher = async (url: RequestInfo | URL, options?: RequestInit) => {
    assert.equal(String(url), "https://places.googleapis.com/v1/places/place-1?sessionToken=session");
    assert.equal(new Headers(options?.headers).get("X-Goog-FieldMask"), "location");
    return Response.json({ location: { latitude: 33.5, longitude: 36.3 } });
  };
  assert.deepEqual(await getPlaceLocation("place-1", "session", fetcher as typeof fetch), { latitude: 33.5, longitude: 36.3 });
  await assert.rejects(getPlaceLocation("place-1", "session", async () => Response.json({}) as Response),
    (error) => error instanceof GooglePlacesError && error.status === 404);
});
