"use client";

import { useEffect, useState } from "react";
import { TileLayer, useMap } from "react-leaflet";
import type { BaseMap } from "./types";
import { useLocale } from "@/components/locale-provider";

export const DEFAULT_BASE_MAP: BaseMap = "google";

function MapNotice({ message }: { message: string }) {
  const { t } = useLocale();
  return (
    <div className="absolute left-1/2 top-24 z-[1000] max-w-[calc(100vw-1.5rem)] -translate-x-1/2 rounded-md border border-[var(--ui-accent)]/25 bg-white px-3 py-2 text-xs font-medium text-[var(--ui-text)] shadow-lg">
      {t(message)}
    </div>
  );
}

function GoogleSatelliteLayer({ onUnavailable }: { onUnavailable?: () => void }) {
  const { locale } = useLocale();
  const map = useMap();
  const [session, setSession] = useState<string | null>(null);
  const [attribution, setAttribution] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/map-tiles/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: locale === "ar" ? "ar" : "en" }),
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Google satellite is unavailable.");
        }
        return response.json() as Promise<{ session?: string }>;
      })
      .then((payload) => {
        if (!payload.session) {
          throw new Error("Google tile session response did not include a token.");
        }
        setSession(payload.session);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") {
          setError(err.message);
          onUnavailable?.();
        }
      });

    return () => controller.abort();
  }, [locale, onUnavailable]);

  useEffect(() => {
    if (!session) return;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        controller?.abort();
        controller = new AbortController();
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
            setAttribution(payload.copyright);
          })
          .catch((cause: Error) => {
            if (cause.name !== "AbortError") onUnavailable?.();
          });
      }, 150);
    };
    map.on("moveend", refresh);
    map.on("zoomend", refresh);
    refresh();
    return () => {
      map.off("moveend", refresh);
      map.off("zoomend", refresh);
      if (timer) clearTimeout(timer);
      controller?.abort();
    };
  }, [map, onUnavailable, session]);

  useEffect(() => {
    if (!attribution) return;
    const escaped = attribution.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[character] ?? character);
    map.attributionControl.addAttribution(escaped);
    return () => { map.attributionControl.removeAttribution(escaped); };
  }, [attribution, map]);

  if (error) return <MapNotice message={error} />;
  if (!session) return <MapNotice message="Loading Google satellite..." />;

  return (
    <TileLayer
      key={session}
      attribution="Google Maps"
      url={`/api/map-tiles/{z}/{x}/{y}?session=${encodeURIComponent(session)}`}
      maxZoom={22}
      keepBuffer={1}
      updateWhenIdle
      updateWhenZooming={false}
      eventHandlers={{ tileerror: () => onUnavailable?.() }}
    />
  );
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

  return (
    <TileLayer
      attribution="Tiles &copy; Esri"
      url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
      maxZoom={19}
      keepBuffer={1}
      updateWhenIdle
      updateWhenZooming={false}
    />
  );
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
    { value: "esri", label: "Esri" },
    { value: "street", label: "Street" },
    { value: "google", label: "Google" },
  ];

  return (
    <div
      data-map-ui="true"
      className="absolute left-3 top-[4.25rem] z-[1000] flex overflow-hidden rounded-lg border border-white/70 bg-white/95 shadow-lg backdrop-blur md:left-5 md:rounded-full"
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {options.map((option) => (
        <button
          key={option.value}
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
