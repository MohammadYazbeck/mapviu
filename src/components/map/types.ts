import type L from "leaflet";
import type { Feature, FeatureCollection, Geometry } from "geojson";

export type ParcelProps = {
  number: string | null;
  zone: number;
  area_sqm: number;
  match_dist_m?: number;
  needs_review: boolean;
  planning_markings?: PlanningMarking[];
};

export type PlanningCategory =
  | "commercial" | "tourism" | "health" | "industrial" | "gardens" | "schools"
  | "recreation" | "religious" | "service_center" | "villas"
  | "existing_housing" | "services";

export type PlanningMarking = {
  category: PlanningCategory;
  extent: "whole" | "partial";
  coverage_pct: number;
};

export type ParcelFeature = Feature<Geometry, ParcelProps>;
export type ParcelFeatureCollection = FeatureCollection<Geometry, ParcelProps>;

export type Selection = {
  index: number;
  feature: ParcelFeature;
  props: ParcelProps;
  center: L.LatLng;
};

export type ParcelStatus = "available" | "reserved" | "sold" | "needs_review";

export type BaseMap = "street" | "google";

export type OverlayTransform = {
  lat: number;
  lng: number;
  rotationDeg: number;
  scale: number;
};

export const DEFAULT_OVERLAY_TRANSFORM: OverlayTransform = {
  lat: 0,
  lng: 0,
  rotationDeg: 0,
  scale: 1,
};

export const BRAND_COLORS = {
  green: "#30776D",
  orange: "#FF5B04",
  navy: "#16232b",
};

export const PLAN_FILL_OPACITY = 0.28;
export const STATUS_COLORS: Record<ParcelStatus, string> = {
  available: "#21bb78",
  reserved: BRAND_COLORS.orange,
  sold: BRAND_COLORS.navy,
  needs_review: "#94a3b8",
};
