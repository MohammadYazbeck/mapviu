import type L from "leaflet";

export function fitSelectedParcel(map: L.Map, bounds: L.LatLngBounds) {
  const { x: width, y: height } = map.getSize();
  if (width >= 768) {
    map.fitBounds(bounds, { padding: [70, 70], maxZoom: 19 });
    return;
  }

  map.fitBounds(bounds, {
    paddingTopLeft: [16, Math.min(110, Math.floor(height * 0.22))],
    paddingBottomRight: [16, Math.min(288, Math.floor(height * 0.52))],
    maxZoom: 19,
  });
}
