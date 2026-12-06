"use client";

import dynamic from "next/dynamic";
import { useLocale } from "@/components/locale-provider";
import type { Polygon } from "geojson";

const PropertyPinMap = dynamic(() => import("@/components/property-pin-map"), { ssr: false,
  loading: () => <div className="aspect-[4/3] w-full rounded-md bg-[var(--ui-border)] sm:aspect-[16/9]" /> });

export function SharedPropertyPin({ latitude, longitude, parcelGeometry }: { latitude: number; longitude: number; parcelGeometry?: Polygon | null }) {
  const { locale } = useLocale();
  return <section className="mt-8">
    <h2 className="mb-4 text-lg font-semibold">{locale === "ar" ? "موقع العقار" : "Property location"}</h2>
    <PropertyPinMap pin={{ latitude, longitude }} highlightGeometry={parcelGeometry} publicView />
    <a href={`https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`}
      target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-semibold text-[var(--ui-primary)] hover:underline">
      {locale === "ar" ? "الاتجاهات" : "Directions"}
    </a>
  </section>;
}
