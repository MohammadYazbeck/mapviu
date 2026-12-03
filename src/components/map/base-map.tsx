"use client";

import { useEffect, useState } from "react";
import { TileLayer } from "react-leaflet";
import type { BaseMap } from "./types";
import { useLocale } from "@/components/locale-provider";

const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
export const DEFAULT_BASE_MAP: BaseMap = GOOGLE_MAPS_API_KEY ? "google" : "esri";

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
  const [session, setSession] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const missingKey = !GOOGLE_MAPS_API_KEY;

  useEffect(() => {
    if (missingKey || !GOOGLE_MAPS_API_KEY) {
      onUnavailable?.();
      return;
    }

    const controller = new AbortController();

    fetch(`https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mapType: "satellite",
        language: locale === "ar" ? "ar" : "en",
        region: "SY",
        highDpi: true,
      }),
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Google tile session failed (${response.status})`);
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
  }, [missingKey, locale, onUnavailable]);

  if (missingKey) return <MapNotice message="Add NEXT_PUBLIC_GOOGLE_MAPS_API_KEY to use Google satellite." />;
  if (error) return <MapNotice message={error} />;
  if (!session || !GOOGLE_MAPS_API_KEY) return <MapNotice message="Loading Google satellite..." />;

  return (
    <TileLayer
      key={session}
      attribution="Google Maps"
      url={`https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${encodeURIComponent(
        session
      )}&key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}`}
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
      className="absolute left-3 top-[4.25rem] z-[1000] flex overflow-hidden rounded-full border border-white/70 bg-white/95 shadow-lg backdrop-blur md:left-5"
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
