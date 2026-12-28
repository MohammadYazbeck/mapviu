"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { looksLikeLink, mapLinkLimit } from "@/lib/map-link";
import { useMapLink } from "./map/use-map-link";
import { MapViewport } from "./map/overlay-controls";
import { PLAN_FILL_OPACITY, STATUS_COLORS } from "./map/types";
import L from "leaflet";
import { GeoJSON, MapContainer, Marker, ZoomControl, useMap, useMapEvents } from "react-leaflet";
import { MapPin, Search } from "lucide-react";
import "leaflet/dist/leaflet.css";
import { useLocale } from "@/components/locale-provider";
import type { ParcelCandidate } from "@/lib/parcel-catalog";
import type { Feature } from "geojson";
import type { PlaceLocation, PlaceSuggestion } from "@/lib/google-places";
import { BaseMapLayer, DEFAULT_BASE_MAP } from "@/components/map/base-map";
import type { BaseMap } from "@/components/map/types";

export type PropertyPin = { latitude: number; longitude: number };

const pinIcon = L.divIcon({
  className: "property-pin-icon",
  html: '<span class="property-pin-marker"><span class="property-pin-dot"></span></span>',
  iconSize: [36, 44],
  iconAnchor: [18, 44],
});

function PinInteraction({ enabled, onChange, onPlaced }: {
  enabled: boolean; onChange: (pin: PropertyPin) => void; onPlaced: () => void;
}) {
  useMapEvents({ click: (event) => {
    if (!enabled) return;
    const target = event.originalEvent.target;
    if (target instanceof Element && target.closest("[data-pin-map-ui], .leaflet-control")) return;
    onChange({ latitude: event.latlng.lat, longitude: event.latlng.lng });
    onPlaced();
  } });
  return null;
}

function PinModeButton({ pin, placingPin, onToggle }: {
  pin: PropertyPin | null; placingPin: boolean; onToggle: () => void;
}) {
  const { locale } = useLocale();
  return <div data-pin-map-ui className="absolute bottom-7 left-3 z-[1000] max-w-[calc(100%_-_5rem)]" onPointerDown={(event) => event.stopPropagation()}>
    {placingPin && <p role="status" className="mb-1 w-fit rounded-sm bg-white px-2 py-1 text-xs font-medium text-[var(--ui-text)] shadow-md">
      {locale === "ar" ? "انقر على الخريطة لوضع الدبوس" : "Tap the map to place the pin"}
    </p>}
    <button type="button" aria-pressed={placingPin} onClick={(event) => { event.stopPropagation(); onToggle(); }}
      className={`flex min-h-10 items-center gap-1.5 rounded-md px-3 text-xs font-semibold shadow-lg ${placingPin ? "bg-[var(--ui-accent)] text-[var(--ui-text)]" : "bg-[var(--ui-text)] text-white hover:bg-[var(--ui-text)]"}`}>
      <MapPin size={15} aria-hidden="true" />
      {placingPin ? locale === "ar" ? "إلغاء وضع الدبوس" : "Cancel placement" : pin ? locale === "ar" ? "نقل الدبوس" : "Move pin" : locale === "ar" ? "إضافة دبوس" : "Add pin"}
    </button>
  </div>;
}

function PlaceSearch({ onGooglePlaceSelected }: { onGooglePlaceSelected: () => void }) {
  const map = useMap();
  const { locale } = useLocale();
  const [query, setQuery] = useState("");
  const link = looksLikeLink(query);
  const reference = useMapLink(link ? query.trim() : "", setQuery);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const revision = useRef(0);
  const token = useRef<string | null>(null);
  const selectedQuery = useRef("");

  useEffect(() => {
    const input = query.trim();
    if (looksLikeLink(input) || input.length < 3 || input === selectedQuery.current) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      token.current ??= crypto.randomUUID();
      const center = map.getCenter();
      setBusy(true);
      try {
        const response = await fetch("/api/places", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "autocomplete", input, sessionToken: token.current,
            center: { latitude: center.lat, longitude: center.lng }, language: locale }), signal: controller.signal });
        if (!response.ok) throw new Error("Place search unavailable.");
        const result = await response.json() as { suggestions: PlaceSuggestion[] };
        if (!controller.signal.aborted) { setSuggestions(result.suggestions); setMessage(result.suggestions.length ? "" : locale === "ar" ? "لا توجد نتائج" : "No places found"); }
      } catch {
        if (!controller.signal.aborted) { setSuggestions([]); setMessage(locale === "ar" ? "البحث غير متاح" : "Place search unavailable"); }
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [locale, map, query]);

  async function choose(place: PlaceSuggestion) {
    const current = ++revision.current;
    setBusy(true);
    try {
      const response = await fetch("/api/places", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "details", placeId: place.id, sessionToken: token.current }) });
      if (!response.ok) throw new Error("Place search unavailable.");
      const result = await response.json() as { location: PlaceLocation };
      if (current !== revision.current) return;
      onGooglePlaceSelected();
      map.flyTo([result.location.latitude, result.location.longitude], 15, { duration: 0.5 });
      selectedQuery.current = place.name;
      setQuery(place.name);
      setSuggestions([]);
      setMessage("");
      token.current = null;
    } catch {
      if (current === revision.current) setMessage(locale === "ar" ? "تعذر فتح الموقع" : "Could not open place");
    } finally { if (current === revision.current) setBusy(false); }
  }

  return <div data-pin-map-ui className="absolute inset-x-3 top-3 z-[1000]" onClick={(event) => event.stopPropagation()}
    onPointerDown={(event) => event.stopPropagation()}>
    <div className="flex h-11 items-center gap-2 rounded-md border border-white bg-white px-3 shadow-md">
      <Search size={17} className="shrink-0 text-[var(--ui-primary)]" aria-hidden="true" />
      <input type="search" value={query} maxLength={mapLinkLimit} aria-label={locale === "ar" ? "ابحث عن مكان" : "Search place"}
        placeholder={locale === "ar" ? "مكان أو رابط خرائط" : "Place or Maps link"}
        onChange={(event) => {
          revision.current++;
          const value = event.target.value;
          if (looksLikeLink(value)) event.target.blur();
          setQuery(looksLikeLink(value) ? value : value.slice(0, 100)); setBusy(false); setSuggestions([]); setMessage(""); selectedQuery.current = ""; }}
        onKeyDown={(event) => {
          if (event.key === "Enter") { event.preventDefault(); if (link) reference.focus(); else if (suggestions[0]) void choose(suggestions[0]); }
          if (event.key === "Escape") setSuggestions([]);
        }}
        className="min-w-0 flex-1 bg-transparent text-sm text-[var(--ui-text)] outline-none" />
    </div>
    {reference.message && <p role="status" className="mt-1 rounded-md bg-white px-3 py-2 text-sm">{reference.message}</p>}
    {!link && (suggestions.length > 0 || message || busy) && <div className="mt-1 max-h-48 overflow-auto rounded-md border border-[var(--ui-border)] bg-white shadow-lg">
      {suggestions.map((place) => <button key={place.id} type="button" onClick={() => void choose(place)}
        className="block w-full border-b border-[var(--ui-border)] px-3 py-2 text-start text-sm hover:bg-[var(--ui-primary-subtle)]">
        <span className="block font-medium">{place.name}</span>
        {place.address && <span className="block text-xs text-[var(--ui-text-secondary)]">{place.address}</span>}
      </button>)}
      {message && <p role="status" className="px-3 py-2 text-xs text-[var(--ui-text-secondary)]">{message}</p>}
      {busy && <p role="status" className="px-3 py-2 text-xs text-[var(--ui-text-secondary)]">{locale === "ar" ? "جاري البحث..." : "Searching..."}</p>}
      {suggestions.length > 0 && <p translate="no" className="px-3 py-1 text-end text-xs text-[var(--ui-text-secondary)]">Google Maps</p>}
    </div>}
  </div>;
}

export default function PropertyPinMap({ pin, onChange, parcels = [], selectedParcelKey, suggestedParcelKey }: {
  pin: PropertyPin | null; onChange?: (pin: PropertyPin) => void;
  parcels?: ParcelCandidate[]; selectedParcelKey?: string | null; suggestedParcelKey?: string | null;
}) {
  const { locale } = useLocale();
  const [baseMap, setBaseMap] = useState<BaseMap>(DEFAULT_BASE_MAP);
  const fallBackToStreet = useCallback(() => setBaseMap("street"), []);
  const [placingPin, setPlacingPin] = useState(false);
  const center: [number, number] = pin ? [pin.latitude, pin.longitude] : [33.51, 36.11];
  return <div className={`relative z-0 isolate aspect-[4/3] w-full overflow-hidden rounded-md border border-[var(--ui-border)] bg-[var(--ui-border)] sm:aspect-[16/9] ${placingPin ? "pin-placement-active" : ""}`} dir="ltr">
    <MapContainer center={center} zoom={pin ? 16 : 13} minZoom={5} maxZoom={19}
      touchZoom bounceAtZoomLimits={false} doubleClickZoom={!L.Browser.mobile}
      scrollWheelZoom={Boolean(onChange)} className="h-full w-full" zoomControl={false}>
      <MapViewport />
      <BaseMapLayer baseMap={baseMap} onGoogleUnavailable={fallBackToStreet} />
      {onChange && <PlaceSearch key={[selectedParcelKey, pin?.latitude, pin?.longitude].join(":")} onGooglePlaceSelected={() => setBaseMap("google")} />}
      {onChange && <ZoomControl position="bottomright" />}
      {onChange && <PinModeButton pin={pin} placingPin={placingPin} onToggle={() => setPlacingPin((current) => !current)} />}
      {onChange && <PinInteraction enabled={placingPin} onChange={onChange} onPlaced={() => setPlacingPin(false)} />}
      {parcels.map((parcel) => <GeoJSON key={parcel.key} data={{ type: "Feature", properties: {}, geometry: parcel.geometry } as Feature}
        interactive={false}
        style={{ color: selectedParcelKey === parcel.key || suggestedParcelKey === parcel.key ? "#FF5B04" : "#30776D",
          weight: selectedParcelKey === parcel.key ? 4 : suggestedParcelKey === parcel.key ? 3 : 1,
          dashArray: suggestedParcelKey === parcel.key && selectedParcelKey !== parcel.key ? "5 4" : undefined,
          fillColor: STATUS_COLORS.available, fillOpacity: PLAN_FILL_OPACITY }} />)}
      {pin && <Marker position={center} icon={pinIcon} title={locale === "ar" ? "موقع العقار" : "Property location"}
        draggable={Boolean(onChange)}
        eventHandlers={onChange ? { dragend: (event) => {
          const location = event.target.getLatLng();
          onChange({ latitude: location.lat, longitude: location.lng });
          setPlacingPin(false);
        } } : undefined} />}
    </MapContainer>
  </div>;
}
