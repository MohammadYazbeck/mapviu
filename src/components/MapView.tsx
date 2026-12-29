"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { MapContainer, ZoomControl } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { FeatureCollection, Geometry } from "geojson";
import { BaseMapLayer } from "@/components/map/base-map";
import { MapSettings, useMapSettings } from "@/components/map/map-settings";
import {
  CameraHud,
  CenterReticle,
  MapViewport,
  FitToSiteButton,
} from "@/components/map/overlay-controls";
import {
  ParcelClickSelector,
  ParcelDetails,
  ParcelLabels,
  SelectedParcelOutline,
  VisibleParcelLayer,
} from "@/components/map/parcel-layers";
import { SearchControl } from "@/components/map/search-control";
import { ListingPins } from "@/components/map/listing-pins";
import { FrontageRuler } from "@/components/map/frontage-ruler";
import type { MapListing } from "@/lib/listing-service";
import { boundsOfFeatureCollection, centroidOf, transformGeojson } from "@/components/map/geometry";
import {
  type OverlayTransform,
  type ParcelFeature,
  type ParcelProps,
  type PlanningMarking,
  type Selection,
} from "@/components/map/types";
import { useLocale } from "@/components/locale-provider";

type LandUseRecord = {
  number: string;
  zone: number;
  area_sqm: number;
  markings: PlanningMarking[];
};

type LandUseAnnotations = {
  source_dxf: string;
  parcel_count: number;
  records: Record<string, LandUseRecord>;
};

function addPlanningMarkings(
  geojson: FeatureCollection<Geometry, ParcelProps>,
  annotations: LandUseAnnotations | null
) {
  if (!annotations || annotations.parcel_count !== geojson.features.length) return;
  for (const [key, record] of Object.entries(annotations.records)) {
    const index = Number(key);
    const feature = geojson.features[index];
    if (!Number.isInteger(index) || !feature) continue;
    const props = feature.properties;
    if (props.number !== record.number || props.zone !== record.zone || props.area_sqm !== record.area_sqm) continue;
    if (Array.isArray(record.markings)) props.planning_markings = record.markings;
  }
}

function readReturnView(key: string) {
  try {
    const view = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Number.isFinite(view?.lat) && Math.abs(view.lat) < 90 && Number.isFinite(view.lng) &&
      Number.isInteger(view.zoom) && view.zoom >= 3 && view.zoom <= 22 &&
      (view.index === null || (Number.isSafeInteger(view.index) && view.index >= 0))) {
      return view as { lat: number; lng: number; zoom: number; index: number | null };
    }
  } catch { /* Storage is optional. */ }
  return null;
}

function saveView(key: string, map: L.Map | null, index: number | null) {
  if (!map) return;
  const { lat, lng } = map.getCenter();
  try {
    localStorage.setItem(key, JSON.stringify({ lat, lng, zoom: map.getZoom(), index }));
  } catch { /* The map also works without browser storage. */ }
}

export default function MapView({ canManageOverlay, initialOverlayTransform, listings, userId, canCreate, catalogVersion }: {
  canCreate: boolean;
  catalogVersion: string;
  userId: string;
  listings: MapListing[];
  canManageOverlay: boolean;
  initialOverlayTransform: OverlayTransform;
}) {
  const { t, locale } = useLocale();
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [connection, setConnection] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<FeatureCollection<Geometry, ParcelProps> | null>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const returnKey = `mapivu.map.view.v1:${userId}:${catalogVersion}`;
  const searchKey = `${returnKey}:search`;
  const [searchReset, setSearchReset] = useState(0);
  const [returnView] = useState(() => readReturnView(returnKey));
  const [selectedIndex, setSelectedIndex] = useState<number | null>(returnView?.index ?? null);
  useEffect(() => {
    if (!map) return;
    const remember = () => saveView(returnKey, map, selectedIndex);
    remember();
    map.on("moveend", remember);
    return () => { map.off("moveend", remember); };
  }, [map, returnKey, selectedIndex]);
  const [navigationSlot, setNavigationSlot] = useState<HTMLDivElement | null>(null);
  const [searchSlot, setSearchSlot] = useState<HTMLDivElement | null>(null);
  const { settings, update } = useMapSettings(userId);
  const { baseMap, boundaries, numbers, pins } = settings;
  const [overlayTransform, setOverlayTransform] = useState(initialOverlayTransform);
  const [initialBounds, setInitialBounds] = useState<L.LatLngBounds | null>(null);

  function selectParcel(selection: Selection | null) {
    setMeasuring(false);
    if (selection) map?.fire("mapivu:property-selected");
    setSelectedIndex(selection?.index ?? null);
  }

  useEffect(() => {
    if (canManageOverlay) return;
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch("/api/map/overlay", { cache: "no-store" });
        if (response.ok && active) {
          const next = await response.json() as OverlayTransform;
          if (active) setOverlayTransform((current) =>
            current.lat === next.lat && current.lng === next.lng &&
            current.rotationDeg === next.rotationDeg && current.scale === next.scale ? current : next);
        }
      } catch { /* Keep the last known alignment until the next refresh. */ }
    };
    const onVisible = () => { if (!document.hidden) void refresh(); };
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 15000);
    document.addEventListener("visibilitychange", onVisible);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [canManageOverlay]);

  useEffect(() => {
    const lost = () => setOffline(true);
    const restored = () => {
      setOffline(false);
      setLoadFailed(false);
      setConnection(value => value + 1);
    };
    window.addEventListener("offline", lost);
    window.addEventListener("online", restored);
    return () => {
      window.removeEventListener("offline", lost);
      window.removeEventListener("online", restored);
    };
  }, []);

  useEffect(() => {
    if (data || offline) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]);
    Promise.all([
      fetch("/api/map/data/parcels_wgs84.geojson", { signal }).then((response) => {
        if (!response.ok) throw new Error("Property data unavailable");
        return response.json() as Promise<FeatureCollection<Geometry, ParcelProps>>;
      }),
      fetch("/api/map/data/parcel-land-use.json", { signal })
        .then((response) => response.ok ? response.json() as Promise<LandUseAnnotations> : null)
        .catch(() => null),
    ]).then(([geojson, annotations]) => {
        if (controller.signal.aborted) return;
        const bounds = boundsOfFeatureCollection(geojson);
        if (!bounds.isValid()) throw new Error("Invalid property bounds");
        addPlanningMarkings(geojson, annotations);
        setInitialBounds(bounds);
        setData(geojson);
      }).catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [data, offline, attempt]);

  const transformOrigin = useMemo(
    () => initialBounds?.getCenter() ?? null,
    [initialBounds]
  );

  const transformedData = useMemo(
    () => (data && transformOrigin ? transformGeojson(data, overlayTransform, transformOrigin) : null),
    [data, overlayTransform, transformOrigin]
  );

  const transformedBounds = useMemo<L.LatLngBounds | null>(
    () => (transformedData ? boundsOfFeatureCollection(transformedData) : null),
    [transformedData]
  );

  const activeSelection = useMemo(() => {
    if (selectedIndex === null || !transformedData) return null;

    const feature = transformedData.features[selectedIndex] as ParcelFeature | undefined;
    if (!feature) return null;

    return {
      index: selectedIndex,
      feature,
      props: feature.properties,
      center: centroidOf(feature),
    };
  }, [selectedIndex, transformedData]);

  if (!transformedData || !transformedBounds) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--ui-text)] text-sm font-medium text-white/80">
        <div role="status" className="text-center">
          {offline ? t("Connection lost") : loadFailed ? t("Could not load properties.") : t("Loading parcels...")}
          {loadFailed && !offline && <button className="mx-auto mt-3 block min-h-11 rounded-lg bg-white px-4 text-[var(--ui-text)]"
            onClick={() => { setLoadFailed(false); setAttempt(value => value + 1); }}>{t("Retry")}</button>}
        </div>
      </div>
    );
  }

  return (
    <div className="mapivu-map relative h-full w-full overflow-hidden bg-[var(--ui-text)]" dir="ltr" data-offline={offline} data-measuring={measuring}>
      {offline && <div role="alert" dir={locale === "ar" ? "rtl" : "ltr"}
        className="pointer-events-none absolute inset-x-0 top-[44%] z-[1300] mx-auto w-fit rounded-lg bg-[var(--ui-text)] px-4 py-2 text-sm font-medium text-white shadow-lg">
        {t("Connection lost")}
      </div>}
      <MapContainer
        ref={setMap}
        center={returnView ? [returnView.lat, returnView.lng] : undefined}
        zoom={returnView?.zoom}
        bounds={returnView ? undefined : transformedBounds}
        boundsOptions={{ padding: [20, 20], animate: false }}
        touchZoom
        doubleClickZoom={!L.Browser.mobile}
        bounceAtZoomLimits={false}
        minZoom={3}
        maxZoom={22}
        className="h-full w-full bg-slate-100"
        preferCanvas
        zoomControl={false}
      >
        <BaseMapLayer key={connection} baseMap={baseMap} />
        {searchSlot && createPortal(
          <SearchControl key={searchReset} storageKey={searchKey} offline={offline} data={transformedData} baseMap={baseMap} selectedIndex={activeSelection?.index ?? null}
            navigationSlot={navigationSlot} onSelect={selectParcel} />, searchSlot)}
        {!activeSelection && <ZoomControl position="topleft" zoomInTitle={t("Zoom in")} zoomOutTitle={t("Zoom out")} />}
        <MapViewport />
        {!activeSelection && <FitToSiteButton bounds={transformedBounds} onReset={() => {
          try {
            localStorage.removeItem(searchKey);
            localStorage.removeItem(returnKey);
          } catch { /* Storage is optional. */ }
          setSearchReset(value => value + 1);
        }} />}
        {!activeSelection && <CameraHud transform={overlayTransform} />}
        {!measuring && <ParcelClickSelector data={transformedData} onSelect={selectParcel} />}
        {!measuring && boundaries && numbers && <ParcelLabels data={transformedData} selectedIndex={selectedIndex} />}
        <VisibleParcelLayer
          measuring={measuring}
          data={transformedData}
          layerKey={`${overlayTransform.lat}-${overlayTransform.lng}-${overlayTransform.rotationDeg}-${overlayTransform.scale}`}
          visible={boundaries}
          onSelect={selectParcel}
        />
        <SelectedParcelOutline selected={activeSelection} />
        {!measuring && pins && <ListingPins listings={listings} data={transformedData} selected={!!activeSelection} onOpen={() => { map?.fire("mapivu:property-selected"); selectParcel(null); }} />}
      </MapContainer>
      <div ref={setSearchSlot} hidden={measuring} />

      {!measuring && <CenterReticle />}
      {!measuring && <MapSettings settings={settings} update={update} broker={!canManageOverlay} selected={!!activeSelection} />}
      {measuring && map && <FrontageRuler map={map} onClose={() => setMeasuring(false)} />}
      {activeSelection && !measuring && <ParcelDetails offline={offline} key={activeSelection.index} selected={activeSelection} navigationRef={setNavigationSlot}
        onMeasure={() => setMeasuring(true)}
        createKey={canCreate ? `${catalogVersion}:${activeSelection.index}` : null}
        onLeave={() => saveView(returnKey, map, activeSelection.index)}
        listings={listings.filter(listing => listing.parcelIndex === activeSelection.index)} onClose={() => selectParcel(null)} />}
    </div>
  );
}
