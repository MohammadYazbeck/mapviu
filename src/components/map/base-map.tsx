"use client";

import { useEffect, useState } from "react";
import { SatelliteGrid } from "./satellite-grid";
import { LoaderCircle } from "lucide-react";
import { TileLayer, useMap } from "react-leaflet";
import type { BaseMap } from "./types";
import { useLocale } from "@/components/locale-provider";

export const DEFAULT_BASE_MAP: BaseMap = "google";

const failureMessages = {
  session: "Could not start Google satellite.",
  viewport: "Could not load Google map credits.",
  tiles: "Some satellite images could not load.",
};

function MapNotice({ retry, reason }: { retry?: () => void; reason?: keyof typeof failureMessages }) {
  const { t, locale } = useLocale();
  return (
    <div role="status" data-map-ui data-pin-map-ui dir={locale === "ar" ? "rtl" : "ltr"}
      className="absolute left-1/2 top-1/2 z-[900] flex w-max max-w-[85%] -translate-x-1/2 -translate-y-1/2 items-center gap-3 rounded-lg bg-white px-4 py-3 text-sm font-medium text-[var(--ui-text)] shadow-md">
      {retry ? <>
        {t(reason ? failureMessages[reason] : "Google satellite is unavailable.")}
        <button type="button" className="min-h-10 shrink-0 rounded-md bg-[var(--ui-primary)] px-3 text-white"
          onClick={event => { event.stopPropagation(); retry(); }}>{t("Retry")}</button>
      </> : <>
        <LoaderCircle aria-hidden="true" size={20} className="shrink-0 text-[var(--ui-primary)] motion-safe:animate-spin" />
        {t("Loading Google satellite...")}
      </>}
    </div>
  );
}

function GoogleSatelliteLayer({ onUnavailable }: { onUnavailable?: () => void }) {
  const { locale } = useLocale();
  const map = useMap();
  const [session, setSession] = useState("");
  // null means pending; "" means only the grid's Google Maps attribution applies.
  const [attribution, setAttribution] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failure, setFailure] = useState<"session" | "tiles" | null>(null);
  const [creditError, setCreditError] = useState(false);
  const [creditRetry, setCreditRetry] = useState(0);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (failure || creditError) onUnavailable?.();
  }, [failure, creditError, onUnavailable]);

  useEffect(() => {
    if (session) return;
    const controller = new AbortController();
    const start = async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        if (controller.signal.aborted) return;
        try {
          const response = await fetch("/api/map-tiles/session", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ language: locale }),
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
          });
          if (response.status >= 400 && response.status < 500) break;
          if (!response.ok) throw Error();
          const payload = await response.json();
          if (!payload.session) throw Error();
          if (!controller.signal.aborted) setSession(payload.session);
          return;
        } catch {
          if (controller.signal.aborted) return;
          if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
        }
      }
      if (!controller.signal.aborted) setFailure("session");
    };
    const timer = setTimeout(start, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [locale, retry, session]);

  // Start credits before Leaflet queues the first screen of images.
  useEffect(() => {
    if (!session) return;
    let controller: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let currentQuery = "";

    async function requestCredits(query: string, signal: AbortSignal, attempt = 0) {
      let delay = 800;
      let retryable = true;
      let reason = "network";
      try {
        const response = await fetch(`/api/map-tiles/viewport?${query}`, {
          priority: "high",
          signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
        });
        if (!response.ok) {
          reason = String(response.status);
          retryable = response.status >= 500 || response.status === 408 || response.status === 429;
          if (response.status === 429) {
            const seconds = Number(response.headers.get("Retry-After"));
            delay = seconds > 0 && seconds <= 60 ? seconds * 1000 + 100 : 3000;
          }
          throw new Error();
        }
        reason = "invalid-response";
        const data = await response.json();
        if (typeof data?.copyright !== "string") throw new Error();
        if (signal.aborted) return;
        setAttribution(data.copyright);
        setCreditError(false);
      } catch (error) {
        if (signal.aborted) return;
        if (retryable && !attempt) {
          timer = setTimeout(() => void requestCredits(query, signal, attempt + 1), delay);
          return;
        }
        currentQuery = "";
        console.warn("[map-tiles] viewport", error instanceof Error && error.name === "TimeoutError" ? "timeout" : reason);
        setCreditError(true);
      }
    }

    const refresh = () => {
      const bounds = map.getBounds();
      const wrap = (longitude: number) => ((longitude + 180) % 360 + 360) % 360 - 180;
      const west = bounds.getWest();
      const east = bounds.getEast();
      const query = new URLSearchParams({
        session,
        zoom: String(Math.floor(map.getZoom())),
        north: String(Math.min(bounds.getNorth(), 89.999)),
        south: String(Math.max(bounds.getSouth(), -89.999)),
        west: String(east - west >= 360 ? -180 : wrap(west)),
        east: String(east - west >= 360 ? 180 : wrap(east)),
      }).toString();
      if (query === currentQuery) return;
      currentQuery = query;
      clearTimeout(timer);
      controller?.abort();
      controller = new AbortController();
      void requestCredits(query, controller.signal);
    };
    let moveTimer: ReturnType<typeof setTimeout> | undefined;
    const moved = () => {
      clearTimeout(moveTimer);
      moveTimer = setTimeout(refresh, 300);
    };
    map.on("moveend", moved);
    refresh();
    return () => {
      map.off("moveend", moved);
      clearTimeout(moveTimer);
      clearTimeout(timer);
      controller?.abort();
    };
  }, [map, creditRetry, session]);

  useEffect(() => {
    if (!session) return;
    const layer = new SatelliteGrid(session);
    const check = () => {
      if (layer.isLoading()) return;
      const missing = layer.hasMissingTiles(map);
      setLoaded(true);
      setFailure(missing ? "tiles" : null);
    };
    layer.on("load", check);
    map.on("moveend", check);
    layer.addTo(map);
    return () => {
      map.off("moveend", check);
      layer.off("load", check);
      layer.remove();
    };
  }, [map, session, retry]);

  useEffect(() => {
    if (!attribution) return;
    const escaped = attribution.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[character] ?? character);
    map.attributionControl.addAttribution(escaped);
    return () => { map.attributionControl.removeAttribution(escaped); };
  }, [attribution, map]);

  if (failure) return <MapNotice reason={failure} retry={() => {
    setFailure(null);
    setCreditError(false);
    setLoaded(false);
    setSession("");
    setAttribution(null);
    setRetry(value => value + 1);
  }} />;
  if (creditError) return <MapNotice reason="viewport" retry={() => {
    setCreditError(false);
    setCreditRetry(value => value + 1);
  }} />;
  return loaded && attribution !== null ? null : <MapNotice />;
}

export function BaseMapLayer({ baseMap, onGoogleUnavailable }: { baseMap: BaseMap; onGoogleUnavailable?: () => void }) {
  const { locale } = useLocale();
  if (baseMap === "street") {
    return (
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
        keepBuffer={1}
        updateWhenIdle
        updateWhenZooming={false}
      />
    );
  }

  if (baseMap === "google") {
    return <GoogleSatelliteLayer key={locale} onUnavailable={onGoogleUnavailable} />;
  }

  return null;
}

export function BaseMapControl({
  value,
  onChange,
}: {
  value: BaseMap;
  onChange: (value: BaseMap) => void;
}) {
  const { t } = useLocale();
  const options: { value: BaseMap; label: string }[] = [
    { value: "street", label: "Street" },
    { value: "google", label: "Google" },
  ];

  return (
    <div
      data-map-ui="true"
      className="absolute left-3 top-[4.25rem] z-[1000] flex overflow-hidden rounded-lg border border-white/70 bg-white/95 shadow-lg backdrop-blur max-[300px]:top-[7rem] md:left-5 md:rounded-full"
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          className={`px-3 py-1.5 text-xs font-semibold transition ${
            value === option.value ? "bg-[var(--ui-primary)] text-white" : "text-[var(--ui-text)] hover:bg-[var(--ui-primary)]/10"
          }`}
          onClick={() => onChange(option.value)}
        >
          {t(option.label)}
        </button>
      ))}
    </div>
  );
}
