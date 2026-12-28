"use client";

import L from "leaflet";
import { useMemo, useState } from "react";
import { Marker, Popup, useMapEvents } from "react-leaflet";
import { MapPin } from "lucide-react";
import type { FeatureCollection, Geometry } from "geojson";
import { useLocale } from "@/components/locale-provider";
import type { MapListing } from "@/lib/listing-service";
import type { ParcelFeature, ParcelProps } from "./types";
import { centroidOf } from "./geometry";

const offers = { sale: "Sale", rent: "Rent", both: "Sale and rent", share: "Share" };
const statuses = { available: "Available", sold: "Sold", rented: "Rented", archived: "Archived" };

export function ListingLinks({ listings, onLeave }: { listings: MapListing[]; onLeave?: () => void }) {
  const { t, locale } = useLocale();
  const money = (amount: number, currency: string | null) =>
    `${amount.toLocaleString(locale === "ar" ? "ar-SY" : "en-US")} ${currency ?? ""}`;
  return <div dir={locale === "ar" ? "rtl" : "ltr"} className="divide-y divide-[var(--ui-border)]">
    {listings.map(item => (
      <a key={item.id} href={`/broker/listings/${item.id}${onLeave ? "?fromMap=1" : ""}`} onClick={onLeave}
        className="block break-words py-2 text-start text-sm hover:underline">
        <bdi className="font-semibold text-[var(--ui-primary)]">{item.title}</bdi>
        <span className="block text-xs text-[var(--ui-text-secondary)]">
          {t(offers[item.offerType])} · {t(statuses[item.status])}
          {item.publicationState === "draft" && ` · ${t("Draft")}`}
        </span>
        <span className="block text-xs font-medium text-[var(--ui-text)]">
          {item.salePrice !== null && <bdi>{money(item.salePrice, item.saleCurrency)}</bdi>}
          {item.salePrice !== null && item.rentPrice !== null && " · "}
          {item.rentPrice !== null && <bdi>{money(item.rentPrice, item.rentCurrency)}
            {item.rentTermMonths && ` / ${item.rentTermMonths} ${t(item.rentTermMonths === 1 ? "month" : "months")}`}
          </bdi>}
        </span>
      </a>
    ))}
  </div>;
}

type Group = { point: L.LatLng; listings: MapListing[] };

export function ListingPins({ listings, data, onOpen, selected }: {
  listings: MapListing[];
  data: FeatureCollection<Geometry, ParcelProps>;
  onOpen: () => void;
  selected: boolean;
}) {
  const { t } = useLocale();
  const [zoom, setZoom] = useState<number | null>(null);
  const map = useMapEvents({ zoomend: event => setZoom(event.target.getZoom()) });
  const points = useMemo(() => listings.flatMap(listing => {
    const parcel = listing.parcelIndex === null ? null : data.features[listing.parcelIndex];
    const point = listing.latitude !== null && listing.longitude !== null
      ? L.latLng(listing.latitude, listing.longitude)
      : parcel ? centroidOf(parcel as ParcelFeature) : null;
    return point ? [{ point, listing }] : [];
  }), [listings, data]);
  const groups = useMemo(() => {
    // Group nearby offers in projected pixels, independent of map panning.
    const cells = new Map<string, Group>();
    for (const { point, listing } of points) {
      const pixel = map.project(point, zoom ?? map.getZoom());
      const cell = `${Math.floor(pixel.x / 40)}:${Math.floor(pixel.y / 40)}`;
      const group = cells.get(cell);
      if (group) group.listings.push(listing);
      else cells.set(cell, { point, listings: [listing] });
    }
    return Array.from(cells.values()).map(group => ({
      ...group,
      icon: L.divIcon({
        className: "property-pin-icon",
        html: `<span class="property-pin-marker">${group.listings.length === 1
          ? '<span class="property-pin-dot"></span>'
          : '<span class="listing-pin-count">' + group.listings.length + '</span>'}</span>`,
        iconSize: [36, 44], iconAnchor: [18, 44], popupAnchor: [0, -40],
      }),
    }));
  }, [map, points, zoom]);
  if (!points.length) return null;
  return <>
    {!selected && <button type="button" data-map-ui="true" title={t("Show my listings")}
      aria-label={t("Show my listings")}
      className="absolute right-3 top-16 z-[1000] flex h-11 min-w-11 items-center justify-center rounded-lg bg-white text-[var(--ui-primary)] shadow-md max-[300px]:top-28 lg:bottom-4 lg:left-[72px] lg:right-auto lg:top-auto"
      onClick={event => {
        event.stopPropagation();
        map.closePopup();
        map.fitBounds(L.latLngBounds(points.map(item => item.point)), {
          paddingTopLeft: [38, 120], paddingBottomRight: [38, 76], maxZoom: 17,
        });
      }}>
      <MapPin size={18} aria-hidden="true" />
    </button>}
    {groups.map(group => <Marker key={group.listings[0].id} position={group.point} icon={group.icon}
      title={group.listings.length === 1 ? group.listings[0].title : `${t("Listings")}: ${group.listings.length}`}
      zIndexOffset={1000} eventHandlers={{ click: onOpen }}>
      <Popup minWidth={160} maxWidth={230} autoPanPaddingTopLeft={[12, 72]} autoPanPaddingBottomRight={[12, 64]}>
        <div className="max-h-[32dvh] overflow-y-auto overscroll-contain">
          <ListingLinks listings={group.listings} />
        </div>
      </Popup>
    </Marker>)}
  </>;
}
