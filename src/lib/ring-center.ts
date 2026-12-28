// Area centroid for a closed GeoJSON exterior ring in longitude, latitude order.
export function ringCenter(ring: number[][]) {
  // Translate first to avoid subtracting nearly equal products on small lots.
  const [originX, originY] = ring[0];
  let area = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < ring.length - 1; i++) {
    const x0 = ring[i][0] - originX, y0 = ring[i][1] - originY;
    const x1 = ring[i + 1][0] - originX, y1 = ring[i + 1][1] - originY;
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
    return { latitude: sy / n, longitude: sx / n };
  }

  return { latitude: originY + cy / (6 * area), longitude: originX + cx / (6 * area) };
}
