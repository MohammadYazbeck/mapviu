"use client";

import L from "leaflet";
import { GeoJSON, Marker, useMap, useMapEvents } from "react-leaflet";
import { useEffect, useMemo, useState } from "react";
import type { FeatureCollection, Geometry, Polygon } from "geojson";
import {
  centroidOf,
  featureContainsLatLng,
  featureIntersectsBounds,
  perimeterOfFeature,
} from "./geometry";
import { PLAN_FILL_OPACITY, STATUS_COLORS, type ParcelFeature, type ParcelProps, type ParcelStatus, type PlanningCategory, type Selection } from "./types";
import { useLocale } from "@/components/locale-provider";
import { lookupParcelLocality } from "@/lib/parcel-locality";
import { toDonums } from "@/lib/area";
import { Check, Copy, Navigation, Ruler, X } from "lucide-react";
import { fitSelectedParcel } from "./parcel-viewport";
import { ListingLinks } from "./listing-pins";
import type { MapListing } from "@/lib/listing-service";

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


export function VisibleParcelLayer({
  measuring,
  data,
  layerKey,
  visible,
  onSelect,
}: {
  data: FeatureCollection<Geometry, ParcelProps>;
  layerKey: string;
  visible: boolean;
  measuring: boolean;
  onSelect: (selection: Selection) => void;
}) {
  const map = useMap();
  const [view, setView] = useState(() => ({
    bounds: map.getBounds(),
    zoom: map.getZoom(),
    version: 0,
  }));

  const indices = useMemo(() => new Map(data.features.map((feature, index) => [feature, index])), [data]);
  useMapEvents({
    moveend: () => {
      const zoom = map.getZoom();
      const bounds = map.getBounds();
      // The overview already contains all properties; keep its canvas on pan.
      setView(current => current.zoom < VIEWPORT_CULL_MIN_ZOOM && zoom < VIEWPORT_CULL_MIN_ZOOM
        ? current : { bounds, zoom, version: current.version + 1 });
    },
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
      key={`${layerKey}-${view.version}-${measuring}`}
      interactive={!measuring}
      data={visibleData}
      style={(feature) => {
        const status = feature ? statusFor(feature.properties as ParcelProps) : "needs_review";
        return {
          color: status === "needs_review" ? "#64748b" : "#1f6e63",
          weight: view.zoom < 16 ? 0.7 : 1,
          opacity: view.zoom < 16 ? 0.65 : 0.9,
          fillColor: STATUS_COLORS[status],
          fillOpacity: PLAN_FILL_OPACITY,
        };
      }}
      onEachFeature={(feature, layer) => {
        if (measuring) return;
        const parcel = feature as ParcelFeature;
        const index = indices.get(parcel);
        if (index === undefined) return;
        layer.on("click", () => onSelect(selectionFromFeature(parcel, index)));
        const needsReview = statusFor(parcel.properties) === "needs_review";
        layer.on("mouseover", (event) => {
          (event.target as L.Path).setStyle({ color: needsReview ? "#334155" : "#00483f", opacity: 1 });
        });
        layer.on("mouseout", (event) => {
          (event.target as L.Path).setStyle({
            color: needsReview ? "#64748b" : "#1f6e63",
            opacity: view.zoom < 16 ? 0.65 : 0.9,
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
        clickedElement instanceof Element &&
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
      if (map.getSize().x < 768 || L.Browser.mobile) {
        map.panInside(event.latlng, {
          paddingTopLeft: [12, 64],
          paddingBottomRight: [12, Math.min(288, map.getSize().y * 0.46)],
          animate: false,
        });
      } else {
        fitSelectedParcel(map, L.geoJSON(targetMatch.parcel).getBounds());
      }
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

// A label is inside if its center is inside and no edge (including a hole) cuts its padded box.
function fitsLabel(map: L.Map, feature: ParcelFeature, center: L.LatLng, box: L.Bounds, zoom: number) {
  if (!featureContainsLatLng(feature, center)) return false;
  const polygon = feature.geometry as Polygon;
  return polygon.coordinates.every(ring => {
    let previous = map.project([ring[0][1], ring[0][0]], zoom);
    for (let i = 1; i <= ring.length; i++) {
      const [lng, lat] = ring[i % ring.length];
      const current = map.project([lat, lng], zoom);
      if (L.LineUtil.clipSegment(previous, current, box)) return false;
      previous = current;
    }
    return true;
  });
}

export function ParcelLabels({ data, selectedIndex }: {
  data: FeatureCollection<Geometry, ParcelProps>;
  selectedIndex: number | null;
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

    const occupied: L.Bounds[] = [];
    const visible: { key: number; center: L.LatLng; icon: L.DivIcon }[] = [];
    const viewport = L.bounds(map.project(bounds.getNorthWest(), zoom), map.project(bounds.getSouthEast(), zoom));
    function consider(index: number) {
      const feature = data.features[index];
      const number = feature?.properties.number;
      if (!number || feature.geometry.type !== "Polygon" || !featureIntersectsBounds(feature, bounds)) return;
      const center = centroidOf(feature);
      if (!bounds.contains(center)) return;
      const position = map.project(center, zoom).round();
      const width = 12 + String(number).length * 7;
      const padding = L.point(width / 2 + 3, 13);
      const box = L.bounds(position.subtract(padding), position.add(padding));
      if (!viewport.contains(box) || occupied.some(other => other.intersects(box))) return;
      if (!fitsLabel(map, feature, center, box, zoom)) return;
      occupied.push(box);
      const content = document.createElement("div");
      content.textContent = String(number);
      const icon = L.divIcon({ className: "parcel-number-label", iconSize: [width, 20], html: content });
      visible.push({ key: index, center, icon });
    }
    if (selectedIndex !== null) consider(selectedIndex);
    data.features.forEach((_, index) => { if (index !== selectedIndex) consider(index); });
    return visible;
  }, [bounds, data, map, selectedIndex, zoom]);

  if (labels.length === 0) return null;

  return (
    <>
      {labels.map((label) => {
        return (
          <Marker
            key={label.key}
            position={label.center}
            interactive={false}
            keyboard={false}
            icon={label.icon}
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
      <div className="mb-1 font-semibold">{count.toLocaleString()} {locale === "ar" ? "عقار محمل" : "properties loaded"}</div>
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
  onMeasure,
  offline,
  selected,
  listings,
  createKey,
  onLeave,
  navigationRef,
  onClose,
}: {
  offline: boolean;
  selected: Selection;
  listings: MapListing[];
  createKey: string | null;
  onLeave: () => void;
  navigationRef: (node: HTMLDivElement | null) => void;
  onMeasure: () => void;
  onClose: () => void;
}) {
  const { t, locale } = useLocale();
  const [lookup, setLookup] = useState<{ key: string; locality: string | null } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"success" | "error" | null>(null);
  useEffect(() => {
    if (!copyStatus) return;
    const timer = setTimeout(() => setCopyStatus(null), 2400);
    return () => clearTimeout(timer);
  }, [copyStatus]);
  const lookupKey = `${selected.center.lat},${selected.center.lng},${locale}`;
  const locality = lookup?.key === lookupKey ? lookup.locality : null;
  useEffect(() => {
    if (offline || locality) return;
    const controller = new AbortController();
    void lookupParcelLocality(selected.center.lat, selected.center.lng, locale, controller.signal)
      .then((locality) => { if (!controller.signal.aborted) setLookup({ key: lookupKey, locality }); })
      .catch(() => { if (!controller.signal.aborted) setLookup({ key: lookupKey, locality: null }); });
    return () => controller.abort();
  }, [selected.center.lat, selected.center.lng, locale, lookupKey, offline, locality]);
  const perimeterM = perimeterOfFeature(selected.feature);
  const planningMarkings = selected.props.planning_markings ?? [];
  const createParams = new URLSearchParams({ parcel: createKey ?? "" });
  if (locality) createParams.set("locality", locality);
  const actionClass = "flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-lg px-1 text-center text-xs! font-semibold!";
  const viewClass = `${actionClass} border border-[var(--ui-border)] text-[var(--ui-primary)] hover:bg-[var(--ui-primary-subtle)]`;
  const hasActions = !!createKey || listings.length > 0;
  const measure = locale === "ar" ? "قياس الواجهة" : "Measure frontage";
  const area = `${selected.props.area_sqm.toLocaleString("en-US")} m²`;
  const coordinates = `${selected.center.lat},${selected.center.lng}`;
  async function copyDetails() {
    const details = [
      `${t("Property number")}: ${selected.props.number ?? t("Unlabeled")}`,
      locality && `${t("Locality")}: ${locality}`,
      `${t("Area")}: ${area}`,
      `${t("Location")}: https://www.google.com/maps/search/?api=1&query=${coordinates}`,
    ].filter(Boolean).join("\n");
    try {
      await navigator.clipboard.writeText(details);
      setCopyStatus("success");
    } catch {
      setCopyStatus("error");
    }
  }
  const measurements = [
    [t("Area"), area],
    [t("Area (donums)"), toDonums(selected.props.area_sqm).toLocaleString("en-US", { maximumFractionDigits: 4 })],
    [t("Perimeter"), formatMeters(perimeterM)],
  ];

  return (
    <section
      aria-label={t("Property details")}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className="absolute inset-x-2 bottom-2 z-[1100] flex max-h-[min(46dvh,16rem)] flex-col rounded-2xl border border-[var(--ui-border)] bg-white px-3 pb-2 pt-1 text-[var(--ui-text)] shadow-md max-md:landscape:max-h-[65dvh] md:inset-x-auto md:right-4 md:bottom-auto md:top-4 md:max-h-[calc(100%-2rem)] md:w-72 md:px-4 md:py-3"
    >
      <div className="flex shrink-0 items-center gap-1">
        <h2 className="min-w-0 flex-1 text-base font-bold leading-tight">
          <span className="text-xs font-medium text-[var(--ui-primary)] rtl:text-sm">{t("Parcel")}</span>{" "}
          <bdi className="break-all text-lg md:text-xl">{selected.props.number ?? t("Unlabeled")}</bdi>
        </h2>
        <div ref={navigationRef} className="empty:hidden lg:hidden" />
        <button type="button" onClick={onClose} aria-label={t("Close parcel details")} title={t("Close parcel details")}
          className="-me-2 flex size-10 shrink-0 items-center justify-center rounded-full text-[var(--ui-text-secondary)] hover:bg-[var(--ui-primary-subtle)]">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain pb-0.5 text-xs text-[var(--ui-text-secondary)] rtl:text-sm">
        {expanded ? <ListingLinks listings={listings} onLeave={onLeave} /> : <>
          <div className="min-h-4 break-words">
            {locality ? <>{t("Locality")}: {locality} <span translate="no">· <bdi>Google Maps</bdi></span></>
              : lookup?.key === lookupKey && t("Area name unavailable")}
          </div>
          <dl className="my-2 grid grid-cols-3 gap-x-1 border-y border-[var(--ui-border)] py-2 md:block">
            {measurements.map(([label, value]) => (
              <div key={label} className="flex flex-col justify-between md:flex-row md:items-center md:py-1">
                <dt>{label}</dt>
                <dd className="text-sm font-semibold tabular-nums text-[var(--ui-text)] [overflow-wrap:anywhere]"><bdi dir="ltr">{value}</bdi></dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="sr-only md:not-sr-only md:w-full">{t("Land-use markings")}</span>
            {!planningMarkings.length && <span>{t("No mapped land-use marking")}</span>}
            {planningMarkings.map((marking) => (
              <div key={marking.category}>
                <span className="font-semibold text-[var(--ui-text)]">{t(MARKING_LABELS[marking.category])}</span>{" "}
                <span className="sr-only md:not-sr-only md:block">{t("Approximate parcel coverage")}: </span>
                ≈ <bdi>{marking.coverage_pct.toLocaleString("en-US", { maximumFractionDigits: 1 })}%</bdi>
                {marking.extent === "partial" ? ` ${t("(partial)")}` : ""}
              </div>
            ))}
            {planningMarkings.length > 1 && <span className="text-amber-800">{t("Multiple markings; verify designation")}</span>}
            {selected.props.needs_review && <span className="font-semibold text-amber-800">{t("Needs review")}</span>}
          </div>
        </>}
      </div>
      <div className="mt-2 flex shrink-0 gap-2 max-[380px]:flex-wrap md:flex-wrap">
        {listings.length === 1 && <a className={viewClass} onClick={onLeave}
          href={`/broker/listings/${listings[0].id}?fromMap=1`}>{t("View listing")}</a>}
        {listings.length > 1 && <button type="button" className={viewClass} aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}>
          {expanded ? t("Property details") : `${t("View listings")} (${listings.length})`}
        </button>}
        {createKey && <a className={`${actionClass} bg-[var(--ui-primary)] text-white hover:bg-[var(--ui-primary-hover)]`}
          onClick={onLeave} href={`/broker/listings/new?${createParams}`}>{t("Add listing")}</a>}
        <div className={`relative flex shrink-0 gap-1 max-[380px]:w-full md:w-full ${hasActions ? "" : "w-full"}`}>
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${coordinates}`}
            target="_blank"
            rel="noopener noreferrer"
            title={t("Get Directions")}
            aria-label={t("Get Directions")}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--ui-primary-subtle)] text-xs font-semibold text-[var(--ui-primary)] hover:underline ${hasActions ? "w-11 max-[380px]:flex-1 md:flex-1" : "flex-1"}`}
          >
            <Navigation size={17} aria-hidden="true" />
            <span className={hasActions ? "hidden max-[380px]:inline md:inline" : ""}>{t("Get Directions")}</span>
          </a>
          <button type="button" onClick={onMeasure} aria-label={measure} title={measure}
            className="grid size-11 place-items-center rounded-lg border border-line text-primary hover:bg-primary-subtle">
            <Ruler size={18} aria-hidden="true" />
          </button>
          <button type="button" onClick={copyDetails}
            title={t("Copy property details")} aria-label={t("Copy property details")}
            className="flex size-11 items-center justify-center rounded-lg border border-[var(--ui-border)] text-[var(--ui-primary)] hover:bg-[var(--ui-primary-subtle)]">
            {copyStatus === "success" ? <Check size={17} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          </button>
          <span role="status" className="pointer-events-none absolute end-0 bottom-full mb-1 w-max max-w-52 rounded-lg bg-[var(--ui-text)] px-3 py-2 text-xs text-white empty:p-0">
            {copyStatus && t(copyStatus === "success" ? "Property details copied" : "Could not copy property details")}
          </span>
        </div>
      </div>
    </section>
  );
}
