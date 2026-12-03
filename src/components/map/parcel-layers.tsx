"use client";

import L from "leaflet";
import { GeoJSON, Marker, useMap, useMapEvents } from "react-leaflet";
import { useEffect, useMemo, useState } from "react";
import type { FeatureCollection, Geometry } from "geojson";
import {
  centroidOf,
  featureContainsLatLng,
  featureIntersectsBounds,
  perimeterOfFeature,
} from "./geometry";
import { STATUS_COLORS, type BaseMap, type ParcelFeature, type ParcelProps, type ParcelStatus, type PlanningCategory, type Selection } from "./types";
import { useLocale } from "@/components/locale-provider";
import { lookupParcelLocality } from "@/lib/parcel-locality";
import { toDonums } from "@/lib/area";

const LABEL_MIN_ZOOM = 17;
const VIEWPORT_CULL_MIN_ZOOM = 15;

const MARKING_LABELS: Record<PlanningCategory, string> = {
  commercial: "Commercial area",
  tourism: "Tourism area",
  health: "Health services",
  industrial: "Industrial activity",
  gardens: "Gardens",
  schools: "School area",
  recreation: "Recreation area",
  religious: "Religious use",
  service_center: "Service center",
  villas: "Villa area",
  existing_housing: "Existing housing",
  services: "Services",
};

function statusFor(props: ParcelProps): ParcelStatus {
  return props.needs_review ? "needs_review" : "available";
}

function selectionFromFeature(feature: ParcelFeature, index: number): Selection {
  return {
    index,
    feature,
    props: feature.properties,
    center: centroidOf(feature),
  };
}

export function ParcelVisibilityToggle({
  visible,
  onChange,
}: {
  visible: boolean;
  onChange: (visible: boolean) => void;
}) {
  const { t } = useLocale();
  return (
    <button
      data-map-ui="true"
      className="absolute left-3 top-[6.9rem] z-[1000] flex items-center gap-2 rounded-full border border-white/70 bg-white/95 px-3 py-2 text-xs font-semibold text-[var(--ui-text)] shadow-lg backdrop-blur hover:bg-white md:left-5"
      onClick={(event) => {
        event.stopPropagation();
        onChange(!visible);
      }}
      onPointerDown={(event) => event.stopPropagation()}
      aria-pressed={visible}
    >
      <span
        className={`relative h-5 w-9 rounded-full transition ${
          visible ? "bg-[var(--ui-primary)]" : "bg-slate-300"
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${
            visible ? "left-[1.125rem]" : "left-0.5"
          }`}
        />
      </span>
      {t("Parcels")}
    </button>
  );
}

export function VisibleParcelLayer({
  data,
  layerKey,
  visible,
  onSelect,
}: {
  data: FeatureCollection<Geometry, ParcelProps>;
  layerKey: string;
  visible: boolean;
  onSelect: (selection: Selection) => void;
}) {
  const map = useMap();
  const [view, setView] = useState(() => ({
    bounds: map.getBounds(),
    zoom: map.getZoom(),
    version: 0,
  }));

  const syncView = () =>
    setView((current) => ({
      bounds: map.getBounds(),
      zoom: map.getZoom(),
      version: current.version + 1,
    }));

  useMapEvents({
    moveend: syncView,
    zoomend: syncView,
  });

  const visibleData = useMemo(() => {
    if (view.zoom < VIEWPORT_CULL_MIN_ZOOM) return data;

    const paddedBounds = view.bounds.pad(0.35);
    return {
      ...data,
      features: data.features.filter((feature) =>
        featureIntersectsBounds(feature as ParcelFeature, paddedBounds)
      ),
    };
  }, [data, view]);

  if (!visible) return null;

  return (
    <GeoJSON
      key={`${layerKey}-${view.version}`}
      data={visibleData}
      style={(feature) => {
        const status = feature ? statusFor(feature.properties as ParcelProps) : "needs_review";
        return {
          color: "#16232b",
          weight: 1,
          fillColor: STATUS_COLORS[status],
          fillOpacity: status === "needs_review" ? 0.24 : 0.5,
        };
      }}
      onEachFeature={(feature, layer) => {
        const parcel = feature as ParcelFeature;
        const index = data.features.indexOf(feature);
        layer.on("click", () => onSelect(selectionFromFeature(parcel, index)));
        layer.on("mouseover", (event) => {
          (event.target as L.Path).setStyle({ fillOpacity: 0.76, weight: 2 });
        });
        layer.on("mouseout", (event) => {
          const status = statusFor(parcel.properties);
          (event.target as L.Path).setStyle({
            fillOpacity: status === "needs_review" ? 0.24 : 0.5,
            weight: 1,
          });
        });
      }}
    />
  );
}

export function ParcelClickSelector({
  data,
  onSelect,
}: {
  data: FeatureCollection<Geometry, ParcelProps>;
  onSelect: (selection: Selection | null) => void;
}) {
  const map = useMap();

  useMapEvents({
    click: (event) => {
      const clickedElement = event.originalEvent.target;
      if (
        clickedElement instanceof HTMLElement &&
        clickedElement.closest("[data-map-ui='true'], .leaflet-control")
      ) {
        return;
      }

      const matches = data.features.flatMap((feature, index) => {
        const parcel = feature as ParcelFeature;
        if (!featureContainsLatLng(parcel, event.latlng)) return [];
        return [{ parcel, index }];
      });

      if (matches.length === 0) {
        onSelect(null);
        return;
      }

      const targetMatch = matches.sort(
        (a, b) => a.parcel.properties.area_sqm - b.parcel.properties.area_sqm
      )[0];
      map.fitBounds(L.geoJSON(targetMatch.parcel).getBounds(), { padding: [70, 70], maxZoom: 19 });
      onSelect(selectionFromFeature(targetMatch.parcel, targetMatch.index));
    },
  });

  return null;
}

export function SelectedParcelOutline({ selected }: { selected: Selection | null }) {
  if (!selected) return null;

  return (
    <GeoJSON
      key={`selected-${selected.index}-${selected.center.lat}-${selected.center.lng}`}
      data={selected.feature}
      interactive={false}
      style={{
        color: "#FF5B04",
        weight: 4,
        opacity: 1,
        fillOpacity: 0,
        lineCap: "round",
        lineJoin: "round",
      }}
    />
  );
}

export function ParcelLabels({
  data,
}: {
  data: FeatureCollection<Geometry, ParcelProps>;
}) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  const [bounds, setBounds] = useState(map.getBounds());

  useMapEvents({
    zoomend: () => setZoom(map.getZoom()),
    moveend: () => setBounds(map.getBounds()),
  });

  const labels = useMemo(() => {
    if (zoom < LABEL_MIN_ZOOM) return [];

    const paddedBounds = bounds.pad(0.15);
    return data.features.flatMap((feature, index) => {
      const number = feature.properties.number;
      if (!number || !featureIntersectsBounds(feature as ParcelFeature, paddedBounds)) return [];

      const center = centroidOf(feature as ParcelFeature);
      if (!bounds.contains(center)) return [];

      return [{ key: index, number, center }];
    });
  }, [bounds, data, zoom]);

  if (labels.length === 0) return null;

  return (
    <>
      {labels.map((label) => {
        return (
          <Marker
            key={label.key}
            position={label.center}
            interactive={false}
            icon={L.divIcon({
              className: "parcel-number-label",
              html: `<div>${label.number}</div>`,
            })}
          />
        );
      })}
    </>
  );
}

export function ParcelLegend({ count }: { count: number }) {
  const { locale, t } = useLocale();
  return (
    <div className="absolute bottom-4 left-4 z-[900] hidden rounded-lg border border-white/60 bg-white/95 px-3 py-2 text-xs text-[var(--ui-text)] shadow-lg backdrop-blur md:block">
      <div className="mb-1 font-semibold">{count.toLocaleString()} {locale === "ar" ? "مقسم محمل" : "parcels loaded"}</div>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm" style={{ background: STATUS_COLORS.available }} />
          {t("Available")}
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm" style={{ background: STATUS_COLORS.needs_review }} />
          {t("Needs review")}
        </div>
      </div>
    </div>
  );
}

function formatMeters(lengthM: number): string {
  if (lengthM >= 100) return `${Math.round(lengthM).toLocaleString()} m`;
  return `${lengthM.toFixed(1)} m`;
}

export function ParcelDetails({
  selected,
  onClose,
}: {
  selected: Selection;
  onClose: () => void;
}) {
  const { t, locale } = useLocale();
  const [lookup, setLookup] = useState<{ key: string; locality: string | null } | null>(null);
  const lookupKey = `${selected.center.lat},${selected.center.lng},${locale}`;
  useEffect(() => {
    const controller = new AbortController();
    void lookupParcelLocality(selected.center.lat, selected.center.lng, locale, controller.signal)
      .then((locality) => { if (!controller.signal.aborted) setLookup({ key: lookupKey, locality }); })
      .catch(() => { if (!controller.signal.aborted) setLookup({ key: lookupKey, locality: null }); });
    return () => controller.abort();
  }, [selected.center.lat, selected.center.lng, locale, lookupKey]);
  const perimeterM = perimeterOfFeature(selected.feature);
  const locality = lookup?.key === lookupKey ? lookup.locality : null;
  const planningMarkings = selected.props.planning_markings ?? [];

  return (
    <div className="absolute inset-x-3 top-3 z-[1100] rounded-lg border border-white/70 bg-white p-4 text-[var(--ui-text)] shadow-xl md:inset-x-auto md:right-4 md:top-4 md:w-72">
      <button
        className="absolute right-3 top-3 rounded-full px-2 py-0.5 text-lg leading-none text-slate-400 hover:bg-slate-100 hover:text-[var(--ui-text)]"
        onClick={onClose}
        aria-label={t("Close parcel details")}
      >
        x
      </button>
      <div className="text-xs font-semibold uppercase tracking-wide text-[var(--ui-primary)]">{t("Parcel")}</div>
      <div className="mt-1 pr-8 text-2xl font-bold" dir="ltr">
        {selected.props.number ?? t("Unlabeled")}
      </div>
      {locality && <div className="mt-1 text-sm font-semibold text-[var(--ui-primary)]">
        {t("Locality")}: {locality} <span translate="no" className="text-xs font-normal text-slate-500">· Google Maps</span>
      </div>}
      {lookup?.key === lookupKey && !locality && <div className="mt-1 text-xs text-slate-500">{t("Area name unavailable")}</div>}
      <div className="mt-3 text-sm">
        {t("Area")}: <span className="font-semibold">{selected.props.area_sqm.toLocaleString()} m2</span>
      </div>
      <div className="mt-1 text-sm">
        {t("Area (donums)")}: <span className="font-semibold">{toDonums(selected.props.area_sqm).toLocaleString("en-US", { maximumFractionDigits: 4 })}</span>
      </div>
      <div className="mt-1 text-sm">
        {t("Perimeter")}: <span className="font-semibold">{formatMeters(perimeterM)}</span>
      </div>
      <div className="mt-3 border-t border-slate-200 pt-3 text-sm">
        <div className="text-xs font-semibold text-slate-500">{t("Land-use markings")}</div>
        {planningMarkings.length === 0 && <div className="mt-1 text-slate-600">{t("No mapped land-use marking")}</div>}
        {planningMarkings.map((marking) => <div key={marking.category} className="mt-2">
          <div className="font-semibold text-[var(--ui-text)]">{t(MARKING_LABELS[marking.category])}</div>
          <div className="mt-0.5 text-xs text-slate-600">
            {t("Approximate parcel coverage")}: {marking.coverage_pct.toLocaleString("en-US", { maximumFractionDigits: 1 })}%
            {marking.extent === "partial" ? ` ${t("(partial)")}` : ""}
          </div>
        </div>)}
        {planningMarkings.length > 1 && <div className="mt-2 text-xs text-[var(--ui-warning)]">
          {t("Multiple markings; verify designation")}
        </div>}
      </div>
      {selected.props.needs_review ? (
        <div className="mt-2 inline-flex rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
          {t("Needs review")}
        </div>
      ) : (
        <div className="mt-2 inline-flex rounded-full bg-[var(--ui-primary)]/10 px-2 py-1 text-xs font-semibold text-[var(--ui-primary)]">
          {t("Available")}
        </div>
      )}
      <a
        href={`https://www.google.com/maps/dir/?api=1&destination=${selected.center.lat},${selected.center.lng}`}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 flex items-center justify-center rounded-md bg-[var(--ui-accent)] px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[var(--ui-accent)]"
      >
        {t("Get Directions")}
      </a>
    </div>
  );
}
