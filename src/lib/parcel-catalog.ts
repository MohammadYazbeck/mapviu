import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { FeatureCollection, Polygon } from "geojson";

type Parcel = { type: "Feature"; geometry: Polygon; bbox: [number, number, number, number]; properties: {
  number: string | null; zone: number; area_sqm: number; needs_review: boolean;
} };
type Catalog = { version: string; features: Parcel[] };
export type ParcelCandidate = { key: string; number: string | null; zone: number; areaSqm: number;
  needsReview: boolean; geometry: Polygon; distanceMeters: number; containsPin: boolean };

let catalog: Catalog | undefined;

function loadCatalog(): Catalog {
  if (catalog) return catalog;
  const raw = readFileSync(path.join(process.cwd(), "private", "data", "parcels_wgs84.geojson"));
  const parsed = JSON.parse(raw.toString()) as FeatureCollection;
  catalog = { version: createHash("sha256").update(raw).digest("hex").slice(0, 16), features: parsed.features as Parcel[] };
  return catalog;
}

function bboxDistance(parcel: Parcel, latitude: number, longitude: number): number {
  const [west, south, east, north] = parcel.bbox;
  const dx = (longitude < west ? west - longitude : longitude > east ? longitude - east : 0) * 111_320 * Math.cos(latitude * Math.PI / 180);
  const dy = (latitude < south ? south - latitude : latitude > north ? latitude - north : 0) * 111_320;
  return Math.hypot(dx, dy);
}

function ringContains(ring: number[][], latitude: number, longitude: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > latitude) !== (yj > latitude) && longitude < ((xj - xi) * (latitude - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function containsPin(parcel: Parcel, latitude: number, longitude: number): boolean {
  const [outer, ...holes] = parcel.geometry.coordinates;
  return Boolean(outer && ringContains(outer, latitude, longitude) && !holes.some((hole) => ringContains(hole, latitude, longitude)));
}

export function nearbyParcels(latitude: number, longitude: number): ParcelCandidate[] {
  const data = loadCatalog();
  return data.features.flatMap((feature, index) => {
    const distanceMeters = bboxDistance(feature, latitude, longitude);
    if (distanceMeters > 150) return [];
    return [{ key: `${data.version}:${index}`, number: feature.properties.number, zone: feature.properties.zone,
      areaSqm: feature.properties.area_sqm, needsReview: feature.properties.needs_review,
      geometry: feature.geometry, distanceMeters, containsPin: containsPin(feature, latitude, longitude) }];
  }).sort((a, b) => Number(b.containsPin) - Number(a.containsPin) || a.distanceMeters - b.distanceMeters || a.areaSqm - b.areaSqm).slice(0, 12);
}

export function parcelForKey(key: string): ParcelCandidate | null {
  const data = loadCatalog();
  const match = /^([0-9a-f]{16}):(\d{1,5})$/.exec(key);
  if (!match || match[1] !== data.version) return null;
  const index = Number(match[2]);
  const feature = data.features[index];
  if (!feature) return null;
  return { key, number: feature.properties.number, zone: feature.properties.zone,
    areaSqm: feature.properties.area_sqm, needsReview: feature.properties.needs_review,
    geometry: feature.geometry, distanceMeters: 0, containsPin: false };
}

export function isParcelNearPin(key: string, latitude: number, longitude: number): boolean {
  const parcel = parcelForKey(key);
  if (!parcel) return false;
  return nearbyParcels(latitude, longitude).some((candidate) => candidate.key === key);
}
