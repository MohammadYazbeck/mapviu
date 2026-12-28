import L from "leaflet";
import { useEffect, useRef, useState } from "react";
import { useMap } from "react-leaflet";
import { useLocale } from "../locale-provider";
import { googleLink, mapCoordinates, shortLink } from "@/lib/map-link";

const icon = L.divIcon({
  className: "mapivu-reference-pin pointer-events-none",
  iconSize: [30, 36], iconAnchor: [15, 36],
  html: '<div style="width:30px;height:30px;border:3px solid white;border-radius:50% 50% 50% 0;background:#2563eb;transform:rotate(-45deg);box-shadow:0 2px 6px #0005;display:grid;place-items:center"><span style="width:10px;height:10px;border-radius:50%;background:white"></span></div>',
});

export function useMapLink(query: string, setQuery: (value: string) => void) {
  const map = useMap();
  const { locale } = useLocale();
  const [state, setState] = useState<"loading" | "invalid" | "failed" | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const { signal } = controller;
    const dismiss = () => {
      controller.abort();
      marker.current?.remove();
      marker.current = null;
    };
    const clear = () => { dismiss(); setQuery(""); };
    map.on("mapivu:property-selected", clear);

    async function open() {
      const url = googleLink(query);
      let location = url && mapCoordinates(url);
      if (url && shortLink(url)) {
        setState("loading");
        try {
          const response = await fetch("/api/places", {
            method: "POST", headers: { "Content-Type": "application/json" }, signal,
            body: JSON.stringify({ action: "map-link", input: query }),
          });
          if (!response.ok && response.status !== 422) throw new Error();
          location = (await response.json()).location;
        } catch {
          if (!signal.aborted) setState("failed");
          return;
        }
      }
      if (signal.aborted) return;
      if (!location) { setState("invalid"); return; }
      setState(null);
      const point = L.latLng(location.latitude, location.longitude);
      map.stop().setView(point, 18, { animate: false });
      marker.current = L.marker(point, { icon, interactive: false, keyboard: false, zIndexOffset: 1500 }).addTo(map);
    }
    const timer = window.setTimeout(open, 180);
    return () => {
      window.clearTimeout(timer);
      map.off("mapivu:property-selected", clear);
      dismiss();
    };
  }, [query, map, setQuery, attempt]);

  const ar = locale === "ar";
  const message = !query ? null : state === "loading" ? (ar ? "جارٍ فتح الرابط..." : "Opening link…")
    : state === "invalid" ? (ar ? "شارك دبوساً من خرائط Google يتضمن إحداثيات الموقع." : "Use a Google Maps link with a dropped pin or exact coordinates.")
    : state === "failed" ? (ar ? "تعذر فتح الرابط. حاول مجدداً." : "Could not open this link. Try again.") : null;
  return { message, focus() {
    if (marker.current) map.setView(marker.current.getLatLng(), 18, { animate: false });
    else setAttempt(n => n + 1);
  } };
}
