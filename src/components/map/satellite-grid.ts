import L from "leaflet";

// Leaflet's default image requests don't expose HTTP status. Resolve each tile
// once, after any transient retry, so load events reflect the final image.
export class SatelliteGrid extends L.GridLayer {
  private requests = new Map<HTMLElement, AbortController>();

  constructor(private session: string) {
    super({ attribution: "Google Maps", maxZoom: 22, keepBuffer: 1, updateWhenIdle: true, updateWhenZooming: false });
    this.on("tileunload", ({ tile }) => {
      this.requests.get(tile)?.abort();
      this.requests.delete(tile);
    });
  }

  protected createTile({ x, y, z }: L.Coords, done: L.DoneCallback) {
    const tile = document.createElement("img");
    tile.alt = "";
    const controller = new AbortController();
    this.requests.set(tile, controller);
    const load = async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (controller.signal.aborted) return;
        try {
          const response = await fetch(`/api/map-tiles/${z}/${x}/${y}?session=${encodeURIComponent(this.session)}`, {
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
          });
          if (response.status >= 400 && response.status < 500) break;
          if (!response.ok) throw Error();
          const url = URL.createObjectURL(await response.blob());
          try {
            tile.src = url;
            await tile.decode();
          } finally {
            URL.revokeObjectURL(url);
          }
          return;
        } catch {
          if (controller.signal.aborted) return;
          if (!attempt) await new Promise(resolve => setTimeout(resolve, 600));
        }
      }
      return new Error("Tile unavailable");
    };
    void load().then(error => {
      this.requests.delete(tile);
      if (!controller.signal.aborted) done(error, tile);
    });
    return tile;
  }

  hasMissingTiles(map: L.Map) {
    const bounds = map.getContainer().getBoundingClientRect();
    const images = this.getContainer()?.querySelectorAll<HTMLImageElement>("img.leaflet-tile");
    return Array.from(images ?? []).some(image => {
      if (image.naturalWidth || this.requests.has(image)) return false;
      const rect = image.getBoundingClientRect();
      return rect.left < bounds.right && rect.right > bounds.left && rect.top < bounds.bottom && rect.bottom > bounds.top;
    });
  }
}
