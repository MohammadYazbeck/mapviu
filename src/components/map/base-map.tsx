"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { TileLayer, useMap } from "react-leaflet";
import type { BaseMap } from "./types";
import { useLocale } from "@/components/locale-provider";

export const DEFAULT_BASE_MAP: BaseMap = "google";

function MapNotice({ retry }: { retry?: () => void }) {
  const { t, locale } = useLocale();
  return (
    <div role="status" data-map-ui data-pin-map-ui dir={locale === "ar" ? "rtl" : "ltr"}
      className="absolute left-1/2 top-1/2 z-[900] flex w-max max-w-[85%] -translate-x-1/2 -translate-y-1/2 items-center gap-3 rounded-lg bg-white px-4 py-3 text-sm font-medium text-[var(--ui-text)] shadow-md">
      {retry ? <>
        {t("Google satellite is unavailable.")}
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
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const fail = useCallback((permanent = false) => {
    if (permanent || attempt >= 2) {
      setFailed(true);
      onUnavailable?.();
    } else {
      setAttempt(attempt + 1);
    }
  }, [attempt, onUnavailable]);
  if (failed) return <MapNotice retry={() => { setAttempt(0); setFailed(false); }} />;
  return <SatelliteAttempt key={locale + attempt} attempt={attempt} fail={fail} />;
}

function SatelliteAttempt({ attempt, fail }: { attempt: number; fail: (permanent?: boolean) => void }) {
  const { locale } = useLocale();
  const map = useMap();
  const [session, setSession] = useState<string | null>(null);
  const [attribution, setAttribution] = useState("");
  const [hasTiles, setHasTiles] = useState(false);
  const tileRetries = useRef(new Map<HTMLImageElement, number>());
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/map-tiles/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ language: locale }),
          signal: controller.signal,
        });
        if (!response.ok) return fail(response.status >= 400 && response.status < 500);
        const payload = await response.json();
        if (!payload.session) return fail();
        setSession(payload.session);
      } catch {
        if (!controller.signal.aborted) fail();
      }
    }, attempt === 0 ? 0 : 500 * attempt);
    const retries = tileRetries.current;
    return () => {
      clearTimeout(timer);
      controller.abort();
      retries.forEach(id => clearTimeout(id));
      retries.clear();
    };
  }, [attempt, fail, locale]);

  const ready = hasTiles && Boolean(attribution);
  useEffect(() => {
    if (ready) return;
    const timeout = window.setTimeout(() => fail(), 15000);
    return () => clearTimeout(timeout);
  }, [ready, fail]);

  useEffect(() => {
    if (!session) return;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = (retry = false) => {
      if (timer) clearTimeout(timer);
      controller?.abort();
      timer = setTimeout(() => {
        controller = new AbortController();
        const { signal } = controller;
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
        });
        fetch(`/api/map-tiles/viewport?${query}`, { signal: controller.signal })
          .then((response) => {
            if (!response.ok) throw new Error("Attribution unavailable");
            return response.json() as Promise<{ copyright?: string }>;
          })
          .then((payload) => {
            if (!payload.copyright) throw new Error("Attribution unavailable");
            if (!signal.aborted) setAttribution(payload.copyright);
          })
          .catch(() => {
            if (signal.aborted) return;
            if (!retry) refresh(true);
            else fail();
          });
      }, retry ? 600 : 150);
    };
    const moved = () => refresh();
    map.on("moveend", moved);
    refresh();
    return () => {
      map.off("moveend", moved);
      if (timer) clearTimeout(timer);
      controller?.abort();
    };
  }, [map, fail, session]);

  useEffect(() => {
    if (!attribution) return;
    const escaped = attribution.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[character] ?? character);
    map.attributionControl.addAttribution(escaped);
    return () => { map.attributionControl.removeAttribution(escaped); };
  }, [attribution, map]);

  return <>
    {!ready && <MapNotice />}
    {session && <TileLayer
      key={session}
      attribution="Google Maps"
      url={`/api/map-tiles/{z}/{x}/{y}?session=${encodeURIComponent(session)}`}
      maxZoom={22}
      keepBuffer={1}
      updateWhenIdle
      updateWhenZooming={false}
      eventHandlers={{
        tileload: () => setHasTiles(true),
        tileerror: ({ tile }) => {
          // A single missing tile must not replace the entire satellite layer.
          if (!(tile instanceof HTMLImageElement) || tile.dataset.retried) return;
          tile.dataset.retried = "1";
          tileRetries.current.set(tile, window.setTimeout(() => {
            tileRetries.current.delete(tile);
            if (tile.isConnected) tile.src = tile.src;
          }, 600));
        },
      }}
    />}
  </>;
}

export function BaseMapLayer({ baseMap, onGoogleUnavailable }: { baseMap: BaseMap; onGoogleUnavailable?: () => void }) {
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
    return <GoogleSatelliteLayer onUnavailable={onGoogleUnavailable} />;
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
