"use client";

import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronUp, RotateCcw, Undo2, X } from "lucide-react";
import { area } from "@turf/area";
import { kinks } from "@turf/kinks";
import { toDonums } from "@/lib/area";
import { useLocale } from "@/components/locale-provider";

const maxPoints = 10;
const meters = (distance: number) => "≈ " + distance.toFixed(2) + " m";

function enclosedArea(points: L.LatLng[]) {
  const polygon: GeoJSON.Polygon = { type: "Polygon", coordinates: [points.map(p => [p.lng, p.lat])] };
  if (kinks(polygon).features.length) return null;
  const result = area(polygon);
  return result >= 0.005 ? result : null;
}

// Try both sides of each segment before hiding a crowded label. The list always shows all lengths.
function placeLabels(map: L.Map, points: L.LatLng[], labels: HTMLElement[], toolbar: HTMLElement | null) {
  const bounds = map.getContainer().getBoundingClientRect();
  const occupied = toolbar ? [toolbar.getBoundingClientRect()] : [];
  for (const point of points) {
    const pixel = map.latLngToContainerPoint(point);
    occupied.push(new DOMRect(bounds.left + pixel.x - 9, bounds.top + pixel.y - 9, 18, 18));
  }
  for (const label of labels) {
    label.style.visibility = "hidden";
    const width = label.offsetWidth;
    const height = label.offsetHeight;
    for (const [x, y] of [[0, 0], [0, height + 28], [width / 2 + 12, height / 2 + 14], [-width / 2 - 12, height / 2 + 14]]) {
      label.style.translate = x + "px " + y + "px";
      const box = label.getBoundingClientRect();
      if (box.left < bounds.left || box.right > bounds.right || box.top < bounds.top || box.bottom > bounds.bottom) continue;
      if (occupied.some(r => box.left < r.right + 3 && box.right > r.left - 3 && box.top < r.bottom + 3 && box.bottom > r.top - 3)) continue;
      occupied.push(box);
      label.style.visibility = "visible";
      break;
    }
  }
}

export function FrontageRuler({ map, onClose }: { map: L.Map; onClose: () => void }) {
  const { locale } = useLocale();
  const ar = locale === "ar";
  const [points, setPoints] = useState<L.LatLng[]>([]);
  const [expanded, setExpanded] = useState(false);
  const toolbar = useRef<HTMLElement>(null);
  // Closing appends the first vertex itself, so undo removes just the closing segment.
  const closed = points.length > 3 && points.at(-1) === points[0];
  const surface = useMemo(() => closed ? enclosedArea(points) : null, [closed, points]);
  const lengths = useMemo(() => points.slice(1).map((end, i) => map.distance(points[i], end)), [map, points]);
  const total = lengths.reduce((sum, length) => sum + length, 0);

  useEffect(() => {
    const zoom = map.doubleClickZoom.enabled();
    map.doubleClickZoom.disable();
    const pick = (event: L.LeafletMouseEvent) => {
      if ((event.originalEvent.target as Element)?.closest("[data-map-ui], .leaflet-control")) return;
      setExpanded(false);
      setPoints(prev => {
        if (prev.length > 3 && prev.at(-1) === prev[0]) return prev;
        if (prev.length >= 3 && map.latLngToContainerPoint(prev[0]).distanceTo(event.containerPoint) <= 16) {
          return [...prev, prev[0]];
        }
        if (prev.length >= maxPoints || prev.some(p => p.equals(event.latlng))) return prev;
        return [...prev, event.latlng];
      });
    };
    map.on("click", pick);
    return () => {
      map.off("click", pick);
      if (zoom) map.doubleClickZoom.enable();
    };
  }, [map]);

  useEffect(() => {
    const layers = L.layerGroup().addTo(map);
    const labels: HTMLElement[] = [];
    if (surface !== null) {
      L.polygon(points, { interactive: false, stroke: false, fillColor: "#00665c", fillOpacity: 0.15 }).addTo(layers);
    }
    if (lengths.length) {
      L.polyline(points, { interactive: false, color: "white", weight: 6 }).addTo(layers);
      L.polyline(points, { interactive: false, color: "#00665c", weight: 3 }).addTo(layers);
      lengths.forEach((length, i) => {
        const start = map.project(points[i]);
        const end = map.project(points[i + 1]);
        const midpoint = map.unproject(start.add(end).divideBy(2));
        const label = L.tooltip({ permanent: true, direction: "top",
          offset: [0, -8], opacity: 1, className: "frontage-distance" })
          .setLatLng(midpoint).setContent(meters(length)).addTo(layers);
        const element = label.getElement();
        if (element) labels.push(element);
      });
    }
    for (const point of closed ? points.slice(0, -1) : points) {
      const first = point === points[0] && !closed;
      L.circleMarker(point, { interactive: false, radius: first ? 9 : 6, color: "white", weight: 2,
        fillColor: first ? "#ef761f" : "#00665c", fillOpacity: 1 }).addTo(layers);
    }
    const layout = () => placeLabels(map, points, labels, toolbar.current);
    layout();
    map.on("moveend resize", layout);
    return () => {
      map.off("moveend resize", layout);
      for (const label of labels) label.hidden = true;
      layers.remove();
    };
  }, [map, points, lengths, closed, surface, expanded]);

  useEffect(() => {
    function escape(event: KeyboardEvent) { if (event.key === "Escape") onClose(); }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [onClose]);

  const close = ar ? "إنهاء القياس" : "Exit measurement";
  const clear = ar ? "مسح القياس" : "Clear measurement";
  const undo = closed ? ar ? "فتح الشكل" : "Reopen shape" : ar ? "تراجع عن آخر نقطة" : "Undo last point";
  const segments = ar ? "أطوال الأضلاع" : "Segment lengths";
  return <section ref={toolbar} aria-label={ar ? "قياس الواجهة" : "Measure frontage"} dir={ar ? "rtl" : "ltr"}
    className="absolute inset-x-2 bottom-[max(8px,env(safe-area-inset-bottom))] z-[1100] mx-auto max-w-sm rounded-xl border border-line bg-white p-2 shadow-md">
    {expanded && <ol aria-label={segments} className="mb-2 grid max-h-[28dvh] grid-cols-2 gap-2 overflow-auto border-b border-line p-2 text-xs tabular-nums">
      {lengths.map((length, i) => <li key={i}><bdi dir="ltr">{i + 1}. {meters(length)}</bdi></li>)}
    </ol>}
    {closed && <div role="status" className="mb-1 border-b border-line px-2 pb-2 text-sm font-semibold">
      {surface === null ? <span className="text-[var(--ui-warning)]">{ar ? "تحقق من تداخل الأضلاع أو استقامة النقاط." : "Check for crossing edges or points in a straight line."}</span> :
        <div className="flex flex-wrap justify-between gap-1">
          <span>{ar ? "المساحة" : "Area"} <bdi dir="ltr">≈ {surface.toLocaleString("en-US", { maximumFractionDigits: 2 })} m²</bdi></span>
          <span><bdi dir="ltr">≈ {toDonums(surface).toLocaleString("en-US", { maximumFractionDigits: 5 })}</bdi> {ar ? "دونم" : "dunums"}</span>
        </div>}
    </div>}
    <div className="flex items-center gap-1">
    <div role="status" className="min-w-0 flex-1 px-1 text-sm font-medium wrap-anywhere">
      {lengths.length ? <>
        <span className="block text-xs text-muted">{closed ? ar ? "المحيط" : "Perimeter" : ar ? "المجموع" : "Total"} · <bdi dir="ltr">{points.length - Number(closed)}/{maxPoints}</bdi></span>
        <bdi dir="ltr" className="text-base font-semibold tabular-nums text-primary">{meters(total)}</bdi>
      </> : points.length ? ar ? "حدد النقطة الثانية" : "Select the second point" : ar ? "حدد النقطة الأولى" : "Select the first point"}
    </div>
    {!!lengths.length && <button type="button" aria-expanded={expanded} aria-label={segments} title={segments}
      className="grid size-10 shrink-0 place-items-center rounded-lg text-primary hover:bg-primary-subtle" onClick={() => setExpanded(!expanded)}>
      <ChevronUp size={18} className={expanded ? "rotate-180" : ""} />
    </button>}
    <button type="button" disabled={!points.length} aria-label={undo} title={undo} onClick={() => { setExpanded(false); setPoints(prev => prev.slice(0, -1)); }}
      className="grid size-11 shrink-0 place-items-center rounded-lg text-primary hover:bg-primary-subtle disabled:opacity-40">
      <Undo2 size={18} className="rtl:scale-x-[-1]" />
    </button>
    <button type="button" disabled={!points.length} aria-label={clear} title={clear} onClick={() => { setExpanded(false); setPoints([]); }}
      className="flex min-h-11 items-center gap-1 rounded-lg bg-primary-subtle px-3 text-primary disabled:opacity-40">
      <RotateCcw size={16} />{ar ? "مسح" : "Clear"}
    </button>
    <button type="button" title={close} aria-label={close} onClick={onClose}
      className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-primary-subtle"><X size={19} /></button>
    </div>
  </section>;
}
