import L from "leaflet";
import type { FeatureCollection, Geometry, MultiPolygon, Polygon } from "geojson";
import type { OverlayTransform, ParcelProps, ParcelFeature } from "./types";

export const METERS_PER_DEG_LAT = 111_320;
export const REF_LAT_FOR_LNG = 33.51;

type BoundsTuple = [number, number, number, number];

export type SegmentDimension = {
  key: string;
  center: L.LatLng;
  lengthM: number;
  angleDeg: number;
};

// True area centroid (shoelace formula) for a polygon exterior ring in
// GeoJSON [lng, lat] order. This keeps labels inside irregular parcels.
export function polygonCentroid(ring: number[][]): L.LatLng {
  let area = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[i + 1];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }

  area *= 0.5;
  if (Math.abs(area) < 1e-12) {
    const n = Math.max(1, ring.length - 1);
    const sx = ring.slice(0, n).reduce((sum, [x]) => sum + x, 0);
    const sy = ring.slice(0, n).reduce((sum, [, y]) => sum + y, 0);
    return L.latLng(sy / n, sx / n);
  }

  return L.latLng(cy / (6 * area), cx / (6 * area));
}

export function centroidOf(feature: ParcelFeature): L.LatLng {
  const geom = feature.geometry as Polygon;
  return polygonCentroid(geom.coordinates[0]);
}

export function metersPerDegLng(lat: number) {
  return METERS_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
}

function extendBBox(bbox: BoundsTuple | null, lng: number, lat: number): BoundsTuple {
  if (!bbox) return [lng, lat, lng, lat];

  bbox[0] = Math.min(bbox[0], lng);
  bbox[1] = Math.min(bbox[1], lat);
  bbox[2] = Math.max(bbox[2], lng);
  bbox[3] = Math.max(bbox[3], lat);
  return bbox;
}

function featureBBox(feature: ParcelFeature): BoundsTuple {
  if (feature.bbox?.length === 4) {
    return feature.bbox as BoundsTuple;
  }

  const geom = feature.geometry as Polygon;
  let bbox: BoundsTuple | null = null;

  for (const ring of geom.coordinates) {
    for (const [lng, lat] of ring) {
      bbox = extendBBox(bbox, lng, lat);
    }
  }

  return bbox ?? [0, 0, 0, 0];
}

export function boundsOfFeatureCollection(data: FeatureCollection<Geometry, ParcelProps>): L.LatLngBounds {
  if (data.bbox?.length === 4) {
    const [west, south, east, north] = data.bbox;
    return L.latLngBounds([south, west], [north, east]);
  }

  const bounds = L.latLngBounds([]);
  for (const feature of data.features) {
    const [west, south, east, north] = featureBBox(feature as ParcelFeature);
    bounds.extend([south, west]);
    bounds.extend([north, east]);
  }

  return bounds;
}

export function featureIntersectsBounds(feature: ParcelFeature, bounds: L.LatLngBounds): boolean {
  const [west, south, east, north] = featureBBox(feature);

  return !(
    east < bounds.getWest() ||
    west > bounds.getEast() ||
    north < bounds.getSouth() ||
    south > bounds.getNorth()
  );
}

function pointInBBox(lng: number, lat: number, bbox: BoundsTuple): boolean {
  const [west, south, east, north] = bbox;
  return lng >= west && lng <= east && lat >= south && lat <= north;
}

function ringContainsLngLat(lng: number, lat: number, ring: number[][]): boolean {
  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crossesLatitude = yi > lat !== yj > lat;

    if (crossesLatitude && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }

  return inside;
}

function polygonContainsLngLat(lng: number, lat: number, coordinates: number[][][]): boolean {
  const [outerRing, ...holes] = coordinates;
  if (!outerRing || !ringContainsLngLat(lng, lat, outerRing)) return false;

  return !holes.some((hole) => ringContainsLngLat(lng, lat, hole));
}

export function featureContainsLatLng(feature: ParcelFeature, latlng: L.LatLng): boolean {
  if (!pointInBBox(latlng.lng, latlng.lat, featureBBox(feature))) return false;

  const geometry = feature.geometry;
  if (geometry.type === "Polygon") {
    return polygonContainsLngLat(latlng.lng, latlng.lat, (geometry as Polygon).coordinates);
  }

  if (geometry.type === "MultiPolygon") {
    return (geometry as MultiPolygon).coordinates.some((polygon) =>
      polygonContainsLngLat(latlng.lng, latlng.lat, polygon)
    );
  }

  return false;
}

function isClosedRing(ring: number[][]): boolean {
  if (ring.length < 2) return false;

  const first = ring[0];
  const last = ring[ring.length - 1];
  return first[0] === last[0] && first[1] === last[1];
}

function segmentCount(ring: number[][]): number {
  if (ring.length < 2) return 0;
  return isClosedRing(ring) ? ring.length - 1 : ring.length;
}

function segmentMeasurement(from: number[], to: number[]) {
  const [lng1, lat1] = from;
  const [lng2, lat2] = to;
  const avgLat = (lat1 + lat2) / 2;
  const dx = (lng2 - lng1) * metersPerDegLng(avgLat);
  const dy = (lat2 - lat1) * METERS_PER_DEG_LAT;
  const lengthM = Math.hypot(dx, dy);
  let angleDeg = -(Math.atan2(dy, dx) * 180) / Math.PI;

  if (angleDeg > 90) angleDeg -= 180;
  if (angleDeg < -90) angleDeg += 180;

  return {
    center: L.latLng((lat1 + lat2) / 2, (lng1 + lng2) / 2),
    lengthM,
    angleDeg,
  };
}

function exteriorRings(feature: ParcelFeature): number[][][] {
  const geometry = feature.geometry;

  if (geometry.type === "Polygon") {
    const exterior = (geometry as Polygon).coordinates[0];
    return exterior ? [exterior] : [];
  }

  if (geometry.type === "MultiPolygon") {
    return (geometry as MultiPolygon).coordinates.flatMap((polygon) =>
      polygon[0] ? [polygon[0]] : []
    );
  }

  return [];
}

export function segmentDimensionsOfFeature(feature: ParcelFeature): SegmentDimension[] {
  return exteriorRings(feature).flatMap((ring, ringIndex) => {
    const count = segmentCount(ring);

    return Array.from({ length: count }, (_, segmentIndex) => {
      const measurement = segmentMeasurement(
        ring[segmentIndex],
        ring[(segmentIndex + 1) % ring.length]
      );

      return {
        key: `${ringIndex}-${segmentIndex}`,
        ...measurement,
      };
    });
  });
}

export function perimeterOfFeature(feature: ParcelFeature): number {
  return segmentDimensionsOfFeature(feature).reduce(
    (sum, dimension) => sum + dimension.lengthM,
    0
  );
}

export function transformGeojson(
  data: FeatureCollection<Geometry, ParcelProps>,
  transform: OverlayTransform,
  origin: L.LatLng
): FeatureCollection<Geometry, ParcelProps> {
  if (
    transform.lat === 0 &&
    transform.lng === 0 &&
    transform.rotationDeg === 0 &&
    transform.scale === 1
  ) {
    return data;
  }

  const rotationRad = (transform.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rotationRad);
  const sin = Math.sin(rotationRad);
  const lngMeters = metersPerDegLng(origin.lat);
  let collectionBBox: BoundsTuple | null = null;

  return {
    ...data,
    features: data.features.map((feature) => {
      const geom = feature.geometry as Polygon;
      let parcelBBox: BoundsTuple | null = null;
      const coordinates = geom.coordinates.map((ring) =>
        ring.map(([lng, lat]) => {
          const x = (lng - origin.lng) * lngMeters;
          const y = (lat - origin.lat) * METERS_PER_DEG_LAT;
          const scaledX = x * transform.scale;
          const scaledY = y * transform.scale;
          const rotatedX = scaledX * cos - scaledY * sin;
          const rotatedY = scaledX * sin + scaledY * cos;
          const transformedLng = origin.lng + rotatedX / lngMeters + transform.lng;
          const transformedLat = origin.lat + rotatedY / METERS_PER_DEG_LAT + transform.lat;

          parcelBBox = extendBBox(parcelBBox, transformedLng, transformedLat);
          collectionBBox = extendBBox(collectionBBox, transformedLng, transformedLat);

          return [
            transformedLng,
            transformedLat,
          ];
        })
      );

      return {
        ...feature,
        bbox: parcelBBox ?? feature.bbox,
        geometry: {
          ...geom,
          coordinates,
        },
      };
    }),
    bbox: collectionBBox ?? data.bbox,
  };
}
