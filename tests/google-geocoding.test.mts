import assert from "node:assert/strict";
import { test } from "node:test";
import { reverseGeocodeLocality } from "../src/lib/google-geocoding";

process.env.GOOGLE_PLACES_API_KEY = "test-key";

test("reverse geocoding uses the server key and selects a named locality", async () => {
  const fetcher = async (url: RequestInfo | URL, options?: RequestInit) => {
    const request = new URL(String(url));
    assert.equal(request.origin, "https://maps.googleapis.com");
    assert.equal(request.searchParams.get("latlng"), "33.5,36.1");
    assert.equal(request.searchParams.get("language"), "en");
    assert.equal(request.searchParams.get("key"), "test-key");
    assert.equal(options?.cache, "no-store");
    return Response.json({ status: "OK", results: [{ address_components: [
      { long_name: "Rif Dimashq", types: ["administrative_area_level_1"] },
      { long_name: "Yafour", types: ["locality"] },
    ] }] });
  };
  assert.equal(await reverseGeocodeLocality(33.5, 36.1, "en", fetcher as typeof fetch), "Yafour");
});

test("reverse geocoding does not invent a locality", async () => {
  assert.equal(await reverseGeocodeLocality(33.5, 36.1, "en", async () => Response.json({ status: "ZERO_RESULTS" })), null);
  assert.equal(await reverseGeocodeLocality(33.5, 36.1, "en", async () => Response.json({ status: "OK", results: [{ address_components: [
    { long_name: "Syria", types: ["country"] },
  ] }] })), null);
});
