import { googleLink, mapCoordinates, shortLink } from "./map-link";

export async function resolveMapLink(input: string, signal: AbortSignal, request = fetch) {
  let url = googleLink(input);
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(6000)]);
  // Only short-link hosts receive a request. Validate every Location before following it.
  for (let hop = 0; url && shortLink(url) && hop < 3; hop++) {
    url.search = "";
    url.hash = "";
    const response = await request(url, { redirect: "manual", signal: timeout, cache: "no-store" });
    await response.body?.cancel();
    const next = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !next) return null;
    url = googleLink(new URL(next, url).href);
  }
  return url && mapCoordinates(url);
}
