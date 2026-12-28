import { test } from "node:test";
import assert from "node:assert/strict";
import { googleLink, mapCoordinates } from "../src/lib/map-link";
import { resolveMapLink } from "../src/lib/resolve-map-link";

const expected = { latitude: 33.5152461, longitude: 36.0985559 };
const full = "https://www.google.com/maps/place/Yafour/@33.5110526,36.083625,6908m/data=!3m1!1e3!4m6!3m5!8m2!3d33.5152461!4d36.0985559!16s%2Fm%2F010fdk_r?entry=ttu";
const signal = new AbortController().signal;

test("extracts shared coordinates instead of a viewport or tracking data", () => {
  for (const input of [full, "https://maps.google.com/?q=33.5152461,36.0985559",
    "https://www.google.com/maps/search/?api=1&query=33.5152461%2C36.0985559",
    "google.com/maps/place/33.5152461,+36.0985559", "https://google.com/maps/dir/?destination=33.5152461,36.0985559"]) {
    assert.deepEqual(mapCoordinates(googleLink(input)!), expected);
  }
  for (const suffix of ["@33,36,17z", "?ll=33,36", "?q=91,36", "?query=0,-181", "place/Yafour"]) {
    assert.equal(mapCoordinates(googleLink("https://www.google.com/maps/" + suffix)!), null);
  }
});

test("resolves Google short URLs without following untrusted redirects", async () => {
  const calls: string[] = [];
  const redirect = (to: string): typeof fetch => async (url, options) => {
    assert.equal(options?.redirect, "manual");
    calls.push(String(url));
    return Response.redirect(to, 302);
  };
  const short = "https://maps.app.goo.gl/abc123";
  assert.deepEqual(await resolveMapLink(short + "?g_st=abc", signal, redirect(full)), expected);
  assert.deepEqual(await resolveMapLink("https://goo.gl/maps/abc123", signal, redirect(full)), expected);
  assert.equal(await resolveMapLink(short, signal, redirect("https://example.com/maps?q=33,36")), null);
  for (const url of ["https://maps.app.goo.gl.example.com/id", "https://maps.app.goo.gl@other.com/a", short + "/nested"]) {
    assert.equal(await resolveMapLink(url, signal, redirect(full)), null);
  }
  assert.deepEqual(calls, [short, "https://goo.gl/maps/abc123", short]);
  assert.equal(await resolveMapLink(short, signal, redirect(short)), null);
  assert.equal(calls.length, 6);
});
