export const mapLinkLimit = 8192;

export function looksLikeLink(value: string) {
  return /^(?:https?:\/\/|(?:www\.|maps\.)?google\.com\/maps|maps\.google\.com\/|maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/i.test(value.trim());
}

export function googleLink(value: string) {
  if (!looksLikeLink(value) || value.length > mapLinkLimit) return null;
  try {
    const input = value.trim();
    const url = new URL(/^https?:/i.test(input) ? input : "https://" + input);
    if (url.username || url.password || url.port) return null;
    url.protocol = "https:";
    if (url.hostname === "maps.google.com" ||
      (["www.google.com", "google.com"].includes(url.hostname) && /^\/maps(?:\/|$)/.test(url.pathname))) return url;
    if ((url.hostname === "maps.app.goo.gl" && /^\/[\w-]+\/?$/.test(url.pathname)) ||
        (url.hostname === "goo.gl" && /^\/maps\/[\w-]+\/?$/.test(url.pathname))) return url;
  } catch { /* Invalid pasted URL. */ }
  return null;
}

export function shortLink(url: URL) {
  return url.hostname === "maps.app.goo.gl" || url.hostname === "goo.gl";
}

function pair(value: string) {
  const match = /^(?:loc:)?\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*(?:\([^)]*\))?$/i.exec(value.trim());
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

export function mapCoordinates(url: URL) {
  if (shortLink(url)) return null;
  for (const key of ["destination", "daddr", "query", "q"]) {
    const value = url.searchParams.get(key);
    if (value) return pair(value);
  }
  let path;
  try { path = decodeURIComponent(url.pathname); } catch { return null; }
  // @lat,lng and ll are viewport centers, not necessarily the shared point.
  const data = path + " " + (url.searchParams.get("data") ?? "");
  const pin = /!3d(-?[\d.]+)!4d(-?[\d.]+)(?=!|\s|$)/.exec(data);
  if (pin) return pair(pin[1] + "," + pin[2]);
  const place = /\/maps\/(?:place|search)\/([^/]+)/.exec(path);
  return place ? pair(place[1].replaceAll("+", " ")) : null;
}
