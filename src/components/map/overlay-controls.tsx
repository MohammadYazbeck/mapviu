"use client";

import {
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  type SetStateAction,
  useEffect,
  useState,
} from "react";
import L, { type LatLngBoundsExpression } from "leaflet";
import { useMap, useMapEvents } from "react-leaflet";
import { useLocale } from "@/components/locale-provider";
import { Scan } from "lucide-react";
import {
  DEFAULT_OVERLAY_TRANSFORM,
  type OverlayTransform,
} from "./types";
import {
  METERS_PER_DEG_LAT,
  REF_LAT_FOR_LNG,
  metersPerDegLng,
} from "./geometry";

export function MapViewport() {
  const map = useMap();

  useEffect(() => {
    // Keep the user's view when mobile browser chrome or the keyboard resizes the map.
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false, debounceMoveend: true });
    });
    const container = map.getContainer();
    observer.observe(container);
    // Cancel browser magnification only over this map. Leaflet still receives the touches.
    const preventZoom = (event: Event) => {
      if (event.cancelable) event.preventDefault();
    };
    const pinch = (event: TouchEvent) => {
      if (event.touches.length > 1) preventZoom(event);
    };
    // Some trackpads send pinch as Ctrl+wheel, including over maps with scroll zoom off.
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey || event.defaultPrevented) return;
      preventZoom(event);
      if (!map.scrollWheelZoom.enabled() && event.deltaY) {
        map.setZoomAround(map.mouseEventToContainerPoint(event), map.getZoom() - Math.sign(event.deltaY));
      }
    };
    const options = { passive: false };
    container.addEventListener("touchstart", pinch, options);
    container.addEventListener("gesturestart", preventZoom, options);
    container.addEventListener("gesturechange", preventZoom, options);
    container.addEventListener("wheel", wheel, options);
    return () => {
      observer.disconnect();
      container.removeEventListener("touchstart", pinch);
      container.removeEventListener("gesturestart", preventZoom);
      container.removeEventListener("gesturechange", preventZoom);
      container.removeEventListener("wheel", wheel);
    };
  }, [map]);

  return null;
}

export function FitToSiteButton({ bounds, onReset }: { bounds: LatLngBoundsExpression | null; onReset: () => void }) {
  const { t } = useLocale();
  const map = useMap();

  return (
    <button
      data-map-ui="true"
      aria-label={t("See whole map")}
      title={t("See whole map")}
      className="absolute bottom-3 right-3 z-[1200] inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/80 bg-[var(--ui-primary)] px-3 text-[13px] font-semibold text-white shadow-[0_4px_18px_rgba(20,33,43,0.24)] transition-colors hover:bg-[var(--ui-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      onClick={(event) => {
        event.stopPropagation();
        if (bounds) {
          map.fitBounds(bounds, { padding: [20, 20], animate: false });
          onReset();
        }
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <Scan size={17} aria-hidden="true" />
      <span className="max-[300px]:sr-only">{t("See whole map")}</span>
    </button>
  );
}

export function CameraHud({ transform }: { transform: OverlayTransform }) {
  const { t } = useLocale();
  const map = useMap();
  const [view, setView] = useState(() => ({
    center: map.getCenter(),
    zoom: map.getZoom(),
  }));

  const syncView = () =>
    setView({
      center: map.getCenter(),
      zoom: map.getZoom(),
    });

  useMapEvents({
    moveend: syncView,
    zoomend: syncView,
  });

  return (
    <div className="absolute right-4 top-4 z-[900] hidden w-64 rounded-lg border border-white/60 bg-white/95 p-3 text-xs text-[var(--ui-text)] shadow-lg backdrop-blur lg:block">
      <div className="mb-2 flex items-center justify-between">
        <div className="font-semibold">{t("Camera")}</div>
        <div className="relative h-10 w-10 rounded-full border border-slate-200 bg-slate-50">
          <div className="absolute left-1/2 top-1 -translate-x-1/2 text-[10px] font-bold text-[var(--ui-accent)]">N</div>
          <div className="absolute left-1/2 top-1/2 h-7 w-px -translate-x-1/2 -translate-y-1/2 bg-[var(--ui-accent)]" />
          <div className="absolute left-1/2 top-1/2 h-px w-7 -translate-x-1/2 -translate-y-1/2 bg-[var(--ui-primary)]" />
          <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--ui-text)]" />
        </div>
      </div>
      <div className="space-y-1" dir="ltr">
        <div>{t("Center")}: {view.center.lat.toFixed(6)}, {view.center.lng.toFixed(6)}</div>
        <div>{t("Zoom")}: {view.zoom.toFixed(2)} | {t("north-up")}</div>
        <div>{t("Overlay")}: {transform.rotationDeg.toFixed(2)}deg | {(transform.scale * 100).toFixed(3)}%</div>
      </div>
    </div>
  );
}

export function CenterReticle() {
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 z-[850] h-8 w-8 -translate-x-1/2 -translate-y-1/2">
      <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-[var(--ui-accent)]/80" />
      <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-[var(--ui-accent)]/80" />
      <div className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--ui-text)] bg-white/95" />
    </div>
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function angleFromCenter(center: L.Point, point: L.Point) {
  return (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI;
}

export function FixedTransformController({
  transform,
  setTransform,
  onSave,
  saveState,
  mobileHidden,
}: {
  transform: OverlayTransform;
  setTransform: Dispatch<SetStateAction<OverlayTransform>>;
  onSave: () => void;
  saveState: "idle" | "saving" | "saved" | "error";
  mobileHidden: boolean;
}) {
  const { locale, t } = useLocale();
  const map = useMap();
  const [movePreview, setMovePreview] = useState({ x: 0, y: 0 });

  const metersNorth = transform.lat * METERS_PER_DEG_LAT;
  const metersEast = transform.lng * metersPerDegLng(REF_LAT_FOR_LNG);

  const stopMapGesture = (event: ReactPointerEvent<HTMLElement>) => {
    event.stopPropagation();
  };

  const startMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();

    const startPoint = L.point(event.clientX, event.clientY);
    const startTransform = { ...transform };
    const mapCenterPoint = map.latLngToContainerPoint(map.getCenter());
    const mapCenterLatLng = map.containerPointToLatLng(mapCenterPoint);

    map.dragging.disable();

    const handleMove = (moveEvent: PointerEvent) => {
      moveEvent.preventDefault();
      const dx = moveEvent.clientX - startPoint.x;
      const dy = moveEvent.clientY - startPoint.y;
      const movedLatLng = map.containerPointToLatLng(L.point(mapCenterPoint.x + dx, mapCenterPoint.y + dy));

      setMovePreview({
        x: clamp(dx, -42, 42),
        y: clamp(dy, -42, 42),
      });
      setTransform({
        ...startTransform,
        lat: startTransform.lat + movedLatLng.lat - mapCenterLatLng.lat,
        lng: startTransform.lng + movedLatLng.lng - mapCenterLatLng.lng,
      });
    };

    const stopDrag = () => {
      map.dragging.enable();
      setMovePreview({ x: 0, y: 0 });
      window.removeEventListener("pointermove", handleMove);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", stopDrag, { once: true });
  };

  const startRotate = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();

    const rect = event.currentTarget.getBoundingClientRect();
    const center = L.point(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const startPoint = L.point(event.clientX, event.clientY);
    const startAngle = angleFromCenter(center, startPoint);
    const startTransform = { ...transform };

    map.dragging.disable();

    const handleMove = (moveEvent: PointerEvent) => {
      moveEvent.preventDefault();
      const currentAngle = angleFromCenter(center, L.point(moveEvent.clientX, moveEvent.clientY));
      setTransform({
        ...startTransform,
        rotationDeg: startTransform.rotationDeg + currentAngle - startAngle,
      });
    };

    const stopDrag = () => {
      map.dragging.enable();
      window.removeEventListener("pointermove", handleMove);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", stopDrag, { once: true });
  };

  return (
    <div
      data-map-ui="true"
      className={`absolute inset-x-3 bottom-3 z-[1000] rounded-lg border border-white/70 bg-white/95 p-3 text-xs text-[var(--ui-text)] shadow-xl backdrop-blur md:inset-x-auto md:left-1/2 md:w-[21rem] md:-translate-x-1/2 ${mobileHidden ? "hidden md:block" : ""}`}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={stopMapGesture}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{t("Overlay controller")}</span>
        <div className="flex items-center gap-2">
          <button type="button" className="rounded border border-[var(--ui-accent)]/25 bg-white px-2 py-1 text-xs font-semibold text-[var(--ui-text)] hover:bg-[var(--ui-accent)]/10"
            onClick={() => setTransform(DEFAULT_OVERLAY_TRANSFORM)}>{t("reset")}</button>
          <button type="button" disabled={saveState === "saving"} onClick={onSave}
            className="rounded bg-[var(--ui-primary)] px-2 py-1 text-xs font-semibold text-white hover:bg-[var(--ui-primary-hover)] disabled:opacity-60">
            {t(saveState === "saving" ? "Saving..." : "Save changes")}
          </button>
        </div>
      </div>
      {saveState === "saved" && <p role="status" className="mb-2 text-[var(--ui-primary)]">{t("Changes saved")}</p>}
      {saveState === "error" && <p role="alert" className="mb-2 text-red-700">{t("Could not save overlay")}</p>}

      <div className="grid grid-cols-[5.75rem_5.75rem_1fr] gap-3 md:grid-cols-[7rem_7rem_1fr]">
        <div
          title={locale === "ar" ? "اسحب لتحريك العقارات" : "Drag to move properties"}
          className="relative h-[5.75rem] w-[5.75rem] cursor-move rounded-md border border-[var(--ui-primary)]/25 bg-[var(--ui-primary)]/5 shadow-inner md:h-28 md:w-28"
          onPointerDown={startMove}
        >
          <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-[var(--ui-primary)]/20" />
          <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-[var(--ui-primary)]/20" />
          <div
            className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[var(--ui-primary)] shadow"
            style={{ transform: `translate(calc(-50% + ${movePreview.x}px), calc(-50% + ${movePreview.y}px))` }}
          />
        </div>

        <div
          title={locale === "ar" ? "اسحب لتدوير العقارات" : "Drag to rotate properties"}
          className="relative h-[5.75rem] w-[5.75rem] cursor-grab rounded-full border border-[var(--ui-accent)]/25 bg-[var(--ui-accent)]/5 shadow-inner md:h-28 md:w-28"
          onPointerDown={startRotate}
        >
          <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--ui-text)]" />
          <div
            className="absolute left-1/2 top-1/2 h-1 w-8 origin-left rounded-full bg-[var(--ui-accent)] md:w-10"
            style={{ transform: `rotate(${transform.rotationDeg - 90}deg)` }}
          />
          <div
            className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[var(--ui-accent)] shadow"
            style={{
              marginLeft: `${Math.cos(((transform.rotationDeg - 90) * Math.PI) / 180) * 36}px`,
              marginTop: `${Math.sin(((transform.rotationDeg - 90) * Math.PI) / 180) * 36}px`,
            }}
          />
        </div>

        <div className="flex min-w-0 flex-col justify-between">
          <label className="block">
            <span className="mb-1 block font-medium">{t("Scale")}</span>
            <input
              type="range"
              min="0.8"
              max="1.2"
              step="0.0005"
              value={transform.scale}
              onChange={(event) =>
                setTransform((current) => ({ ...current, scale: Number(event.target.value) }))
              }
              className="w-full accent-[var(--ui-primary)]"
            />
          </label>
          <div className="text-[11px] leading-5" dir="ltr">
            {metersNorth.toFixed(1)}m N, {metersEast.toFixed(1)}m E
            <br />
            {transform.rotationDeg.toFixed(2)}deg, {(transform.scale * 100).toFixed(3)}%
          </div>
        </div>
      </div>
    </div>
  );
}
