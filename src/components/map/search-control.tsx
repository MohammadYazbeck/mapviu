"use client";

import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { useMap } from "react-leaflet";
import type { FeatureCollection, Geometry } from "geojson";
import { boundsOfFeatureCollection, centroidOf } from "./geometry";
import { fitSelectedParcel } from "./parcel-viewport";
import type { BaseMap, ParcelFeature, ParcelProps, Selection } from "./types";
import type { PlaceSuggestion, PlaceLocation } from "@/lib/google-places";
import { useLocale } from "@/components/locale-provider";
import { t as translate } from "@/lib/locale";
import { lookupParcelLocality } from "@/lib/parcel-locality";

type SearchMatch = { feature: ParcelFeature; index: number };
type SearchMode = "parcel" | "place";

function normalizePropertyNumber(value: string): string {
  return value.trim().replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x6f0 ? code - 0x6f0 : code - 0x660);
  });
}

export function SearchControl({ data, baseMap, selectedIndex, onSelect }: {
  data: FeatureCollection<Geometry, ParcelProps>;
  baseMap: BaseMap;
  selectedIndex: number | null;
  onSelect: (selection: Selection | null) => void;
}) {
  const { locale, t } = useLocale();
  const map = useMap();
  const searchCenter = useMemo(() => boundsOfFeatureCollection(data).getCenter(), [data]);
  const [mode, setMode] = useState<SearchMode>("place");
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [choices, setChoices] = useState<SearchMatch[]>([]);
  const [searchedNumber, setSearchedNumber] = useState("");
  const [localities, setLocalities] = useState<Record<number, string | null>>({});
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [busy, setBusy] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const token = useRef<string | null>(null);
  const selectedQuery = useRef("");

  useEffect(() => {
    if (choices.length === 0) return;
    const controller = new AbortController();
    for (const choice of choices) {
      const center = centroidOf(choice.feature);
      void lookupParcelLocality(center.lat, center.lng, locale, controller.signal)
        .then((locality) => {
          if (!controller.signal.aborted) setLocalities((current) => ({ ...current, [choice.index]: locality }));
        }).catch(() => {});
    }
    return () => controller.abort();
  }, [choices, locale]);

  useEffect(() => {
    const input = query.trim();
    if (mode !== "place" || input.length < 3 || input === selectedQuery.current) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      token.current ??= crypto.randomUUID();
      const center = searchCenter;
      try {
        const response = await fetch("/api/places", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "autocomplete", input, sessionToken: token.current,
            center: { latitude: center.lat, longitude: center.lng }, language: locale }),
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Place search unavailable.");
        setSuggestions(result.suggestions as PlaceSuggestion[]);
        setMessage(result.suggestions.length ? null : translate(locale, "No places found."));
      } catch (error) {
        if (!controller.signal.aborted) {
          setSuggestions([]);
          setMessage(error instanceof Error ? translate(locale, error.message) : translate(locale, "Place search unavailable."));
        }
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }, 400);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [locale, mode, query, searchCenter]);

  function switchMode(next: SearchMode) {
    if (mode === next) return;
    setMode(next);
    setQuery("");
    setMessage(null);
    setChoices([]);
    setSearchedNumber("");
    setLocalities({});
    setSuggestions([]);
    setBusy(false);
    setSearchFocused(false);
    selectedQuery.current = "";
  }

  function goToParcel(target: SearchMatch) {
    const layer = L.geoJSON(target.feature);
    fitSelectedParcel(map, layer.getBounds());
    onSelect({ index: target.index, feature: target.feature,
      props: target.feature.properties, center: centroidOf(target.feature) });
    setMessage(null);
  }

  async function goToPlace(place: PlaceSuggestion) {
    if (selecting) return;
    setSelecting(true);
    setMessage(null);
    try {
      const response = await fetch("/api/places", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "details", placeId: place.id, sessionToken: token.current }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Place search unavailable.");
      const location = result.location as PlaceLocation;
      onSelect(null);
      map.flyTo([location.latitude, location.longitude], 14, { duration: 0.8 });
      selectedQuery.current = place.name;
      setQuery(place.name);
      setSuggestions([]);
      token.current = null;
    } catch (error) {
      setMessage(error instanceof Error ? t(error.message) : t("Place search unavailable."));
    } finally {
      setSelecting(false);
    }
  }

  async function goToNearbyPlace(input: string) {
    if (busy || selecting) return;
    setBusy(true);
    setMessage(null);
    setSearchFocused(false);
    token.current ??= crypto.randomUUID();
    try {
      const response = await fetch("/api/places", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "autocomplete", input, sessionToken: token.current,
          center: { latitude: searchCenter.lat, longitude: searchCenter.lng }, language: locale }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Place search unavailable.");
      const place = (result.suggestions as PlaceSuggestion[])[0];
      if (!place) {
        setMessage(t("No places found."));
        return;
      }
      await goToPlace(place);
    } catch (error) {
      setMessage(error instanceof Error ? t(error.message) : t("Place search unavailable."));
    } finally {
      setBusy(false);
    }
  }

  function searchParcel() {
    const q = normalizePropertyNumber(query);
    if (!q) return;
    setQuery(q);
    setSearchedNumber(q);
    onSelect(null);
    setChoices([]);
    const matches = data.features.flatMap((feature, index) =>
      normalizePropertyNumber(feature.properties.number ?? "") === q ? [{ feature: feature as ParcelFeature, index }] : []);
    if (matches.length === 0) {
      setMessage(`${t("No parcel found with number")} "${q}"`);
    } else if (matches.length === 1) {
      goToParcel(matches[0]);
    } else {
      setMessage(null);
      setChoices(matches);
    }
  }

  function search() {
    if (mode === "parcel") searchParcel();
    else if (suggestions.length) void goToPlace(suggestions[0]);
    else if (query.trim().length < 3) setMessage(t("Enter at least 3 characters."));
  }

  return <div data-map-ui="true" className="absolute left-3 right-3 top-3 z-[1100] md:right-auto md:left-5"
    onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setSearchFocused(false); }}>
    <div className="flex w-full max-w-md items-center gap-1.5 max-[300px]:flex-wrap">
      <div className="inline-flex h-10 shrink-0 items-center rounded-full border border-white/70 bg-white/95 p-0.5 shadow-lg max-[300px]:w-full" aria-label={t("Search mode")}>
        {(["parcel", "place"] as const).map((item) => <button key={item} type="button" aria-pressed={mode === item}
          onClick={() => switchMode(item)} className={`h-9 rounded-full px-2.5 text-xs font-semibold transition-colors ${mode === item ? "bg-[var(--ui-primary)] text-white" : "text-[var(--ui-text)] hover:bg-[var(--ui-primary-subtle)]"}`}>
          {t(item === "parcel" ? "Site plan" : "Place")}
        </button>)}
      </div>
      <input type="search" value={query} maxLength={100} aria-label={t(mode === "parcel" ? "Property number" : "Search a place")}
        onFocus={() => setSearchFocused(true)}
        onChange={(event) => {
          setQuery(mode === "parcel" ? normalizePropertyNumber(event.target.value) : event.target.value);
          setMessage(null);
          setChoices([]);
          setSearchedNumber("");
          setLocalities({});
          setSuggestions([]);
          setBusy(mode === "place" && event.target.value.trim().length >= 3);
          selectedQuery.current = "";
        }}
        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); search(); } else if (event.key === "Escape") { setSuggestions([]); setChoices([]); } }}
        placeholder={t(mode === "parcel" ? "Property number" : "Search a place")}
        dir={mode === "parcel" ? "ltr" : "auto"}
        className="h-10 min-w-0 flex-1 rounded-full border border-white/70 bg-white/95 px-3 text-sm text-[var(--ui-text)] shadow-lg outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-[var(--ui-primary)]" />
      <button type="button" onClick={search} aria-label={t("Search")} title={t("Search")}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--ui-text)] text-white shadow-lg hover:bg-[var(--ui-text)]">
        <Search size={18} aria-hidden="true" />
      </button>
    </div>
    {(message || busy || selecting) && <div role="status" className="mt-2 max-w-md rounded-md border border-[var(--ui-accent)]/25 bg-white px-3 py-2 text-xs font-medium text-[var(--ui-text)] shadow-lg">
      {selecting ? t("Opening place...") : busy ? t("Searching places...") : message}
    </div>}
    {mode === "place" && searchFocused && !query.trim() && <div className="mt-2 max-w-md overflow-hidden rounded-md border border-[var(--ui-border)] bg-white shadow-lg">
      <p className="px-3 pt-2 text-xs font-semibold text-[var(--ui-text-secondary)]">{t("Nearby places")}</p>
      {[
        { query: "Yafour, Syria", label: locale === "ar" ? "يعفور" : "Yafour" },
        { query: "As-Saboura, Syria", label: locale === "ar" ? "الصبورة" : "As-Saboura" },
      ].map((place) => <button key={place.query} type="button" disabled={busy || selecting}
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => void goToNearbyPlace(place.query)}
        className="block min-h-11 w-full px-3 py-2 text-start text-sm text-[var(--ui-text)] hover:bg-[var(--ui-primary-subtle)] disabled:opacity-60">
        {place.label}
      </button>)}
      <p translate="no" className="border-t border-[var(--ui-border)] px-3 py-1.5 text-end text-xs text-[var(--ui-text-secondary)]">Google Maps</p>
    </div>}
    {mode === "parcel" && choices.length > 0 && <div className="mt-2 max-w-md overflow-hidden rounded-lg border border-[var(--ui-border)] bg-white shadow-lg">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--ui-border)] px-3 py-2 text-xs font-semibold text-[var(--ui-text)]">
        <span>{choices.length} {t("parcels are numbered")} <bdi dir="ltr">{searchedNumber}</bdi></span>
        <button type="button" onClick={() => setChoices([])} aria-label={t("Close")} title={t("Close")}
          className="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-[var(--ui-primary-subtle)]"><X size={16} aria-hidden="true" /></button>
      </div>
      <ul className="max-h-52 divide-y divide-[var(--ui-border)] overflow-auto">
      {choices.map((choice) => <li key={choice.index}><button type="button" onClick={() => goToParcel(choice)} aria-current={selectedIndex === choice.index ? "true" : undefined}
        className={`block min-h-11 w-full px-3 py-2 text-start text-sm text-[var(--ui-text)] hover:bg-[var(--ui-primary-subtle)] ${selectedIndex === choice.index ? "bg-[var(--ui-primary-subtle)]" : ""}`}>
        <span className="block font-semibold">{t("Property number")} <bdi dir="ltr">{choice.feature.properties.number}</bdi></span>
        <span className="block text-xs text-[var(--ui-text-secondary)]">{localities[choice.index] ? `${t("Locality")}: ${localities[choice.index]}` : t("Area name unavailable")} | {choice.feature.properties.area_sqm.toLocaleString(locale === "ar" ? "ar-SY" : "en-US")} m²</span>
      </button></li>)}
      </ul>
      {baseMap === "google" && <p translate="no" className="border-t border-[var(--ui-border)] px-3 py-1.5 text-end text-xs text-[var(--ui-text-secondary)]">Google Maps</p>}
    </div>}
    {mode === "place" && suggestions.length > 0 && <div className="mt-2 max-w-md overflow-hidden rounded-md border border-[var(--ui-border)] bg-white shadow-lg">
      <ul className="max-h-60 divide-y divide-[var(--ui-border)] overflow-y-auto">
        {suggestions.map((place) => <li key={place.id}><button type="button" disabled={selecting} onClick={() => void goToPlace(place)}
          className="block min-h-11 w-full px-3 py-2 text-start hover:bg-[var(--ui-primary-subtle)] disabled:opacity-60">
          <span className="block text-sm font-medium text-[var(--ui-text)]">{place.name}</span>
          {place.address && <span className="block text-xs text-[var(--ui-text-secondary)]">{place.address}</span>}
        </button></li>)}
      </ul>
      <p translate="no" className="border-t border-[var(--ui-border)] px-3 py-1.5 text-end text-xs font-normal text-[var(--ui-text-secondary)]">Google Maps</p>
    </div>}
  </div>;
}
