"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MapContainer, ZoomControl } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { FeatureCollection, Geometry } from "geojson";
import { BaseMapControl, BaseMapLayer, DEFAULT_BASE_MAP } from "@/components/map/base-map";
import {
  CameraHud,
  CenterReticle,
  FitToBounds,
  FitToSiteButton,
  FixedTransformController,
} from "@/components/map/overlay-controls";
import {
  ParcelClickSelector,
  ParcelDetails,
  ParcelLabels,
  ParcelLegend,
  ParcelVisibilityToggle,
  SelectedParcelOutline,
  VisibleParcelLayer,
} from "@/components/map/parcel-layers";
import { SearchControl } from "@/components/map/search-control";
import { boundsOfFeatureCollection, centroidOf, transformGeojson } from "@/components/map/geometry";
import {
  type BaseMap,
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

export default function MapView({ canManageOverlay, initialOverlayTransform }: {
  canManageOverlay: boolean;
  initialOverlayTransform: OverlayTransform;
}) {
  const { t } = useLocale();
  const [data, setData] = useState<FeatureCollection<Geometry, ParcelProps> | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [baseMap, setBaseMap] = useState<BaseMap>(DEFAULT_BASE_MAP);
  const fallBackToEsri = useCallback(() => setBaseMap("esri"), []);
  const [showParcels, setShowParcels] = useState(false);
  const [overlayTransform, setOverlayTransform] = useState(initialOverlayTransform);
  const [overlaySaveState, setOverlaySaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [initialBounds, setInitialBounds] = useState<L.LatLngBounds | null>(null);

  function selectParcel(selection: Selection | null) {
    setSelected(selection);
    if (selection) setBaseMap("google");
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

  async function saveOverlay() {
    setOverlaySaveState("saving");
    try {
      const response = await fetch("/api/map/overlay", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(overlayTransform),
      });
      if (!response.ok) throw new Error("Overlay save failed.");
      setOverlayTransform(await response.json() as OverlayTransform);
      setOverlaySaveState("saved");
    } catch {
      setOverlaySaveState("error");
    }
  }

  useEffect(() => {
    Promise.all([
      fetch("/api/map/data/parcels_wgs84.geojson").then((response) => response.json() as Promise<FeatureCollection<Geometry, ParcelProps>>),
      fetch("/api/map/data/parcel-land-use.json")
        .then((response) => response.ok ? response.json() as Promise<LandUseAnnotations> : null)
        .catch(() => null),
    ]).then(([geojson, annotations]) => {
        addPlanningMarkings(geojson, annotations);
        setInitialBounds(boundsOfFeatureCollection(geojson));
        setData(geojson);
      });
  }, []);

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
    if (!selected || !transformedData) return null;

    const feature = transformedData.features[selected.index] as ParcelFeature | undefined;
    if (!feature) return null;

    return {
      index: selected.index,
      feature,
      props: feature.properties,
      center: centroidOf(feature),
    };
  }, [selected, transformedData]);

  if (!transformedData) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--ui-text)] text-sm font-medium text-white/80">
        {t("Loading parcels...")}
      </div>
    );
  }

  return (
    <div className={`mapivu-map relative h-full w-full overflow-hidden bg-[var(--ui-text)] ${activeSelection || canManageOverlay ? "map-controls-lifted" : ""}`} dir="ltr">
      <MapContainer
        center={[33.51, 36.11]}
        zoom={14}
        minZoom={3}
        maxZoom={22}
        className="h-full w-full bg-slate-100"
        preferCanvas
        zoomControl={false}
      >
        <ZoomControl position="bottomright" />
        <BaseMapLayer baseMap={baseMap} onGoogleUnavailable={fallBackToEsri} />
        <SearchControl data={transformedData} baseMap={baseMap} onSelect={selectParcel} onGooglePlaceSelected={() => setBaseMap("google")} />
        <BaseMapControl value={baseMap} onChange={setBaseMap} />
        <ParcelVisibilityToggle visible={showParcels} onChange={setShowParcels} />
        <FitToBounds bounds={initialBounds} />
        <FitToSiteButton bounds={transformedBounds} />
        <CameraHud transform={overlayTransform} />
        {canManageOverlay && <FixedTransformController transform={overlayTransform}
          setTransform={(value) => { setOverlaySaveState("idle"); setOverlayTransform(value); }}
          onSave={() => void saveOverlay()} saveState={overlaySaveState} mobileHidden={Boolean(activeSelection)} />}
        <ParcelClickSelector data={transformedData} onSelect={selectParcel} />
        {showParcels && <ParcelLabels data={transformedData} />}
        <VisibleParcelLayer
          data={transformedData}
          layerKey={`${overlayTransform.lat}-${overlayTransform.lng}-${overlayTransform.rotationDeg}-${overlayTransform.scale}`}
          visible={showParcels}
          onSelect={selectParcel}
        />
        <SelectedParcelOutline selected={activeSelection} />
      </MapContainer>

      <CenterReticle />
      {showParcels && <ParcelLegend count={transformedData.features.length} />}
      {activeSelection && <ParcelDetails selected={activeSelection} onClose={() => setSelected(null)} />}
    </div>
  );
}
