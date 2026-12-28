"use client";

import dynamic from "next/dynamic";
import { useLocale } from "@/components/locale-provider";
import { Navigation } from "lucide-react";

const PropertyPinMap = dynamic(() => import("@/components/property-pin-map"), { ssr: false,
  loading: () => <div className="aspect-[4/3] w-full rounded-md bg-[var(--ui-border)] sm:aspect-[16/9]" /> });

export function SharedPropertyPin({ latitude, longitude }: { latitude: number; longitude: number }) {
  const { locale } = useLocale();
  return <section className="mt-8">
    <h2 className="mb-4 text-lg font-semibold">{locale === "ar" ? "موقع العقار" : "Property location"}</h2>
    <div className="relative">
      <PropertyPinMap pin={{ latitude, longitude }} />
      <a href={`https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`}
        target="_blank" rel="noopener noreferrer" className="shared-map-directions">
        <Navigation size={16} aria-hidden="true" />
        {locale === "ar" ? "الاتجاهات" : "Directions"}
      </a>
    </div>
  </section>;
}
