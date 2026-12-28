import type { SharedListing } from "./share-service";
import { t, type Locale } from "./locale";
import { propertyLabels } from "./listing-filters";

const offers = {
  sale: ["For sale", "للبيع"], rent: ["For rent", "للإيجار"],
  both: ["For sale or rent", "للبيع أو الإيجار"], share: ["Share for sale", "حصة للبيع"],
};

export function shareDescription(item: SharedListing, locale: Locale) {
  const ar = locale === "ar";
  const label = propertyLabels[item.propertyType as keyof typeof propertyLabels];
  const offer = offers[item.offerType][ar ? 1 : 0];
  const location = [...new Set([item.neighborhood, item.city, item.governorate].filter(Boolean))];
  if (item.showLocation && item.street) location.unshift(item.street);
  const number = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 3 });
  const facts = [];
  if (item.areaSquareMeters != null) facts.push(`${t(locale, "Area")}: ${number(item.areaSquareMeters)} ${ar ? "م²" : "m²"}`);
  if (item.bedrooms != null) facts.push(`${t(locale, "Bedrooms")}: ${item.bedrooms}`);
  if (item.bathrooms != null) facts.push(`${t(locale, "Bathrooms")}: ${item.bathrooms}`);
  if (item.floor != null) facts.push(`${t(locale, "Floor")}: ${item.floor}`);

  const prices = [];
  if (item.showPrice && item.salePrice != null && item.saleCurrency) {
    const sale = item.offerType === "share" ? "Share price" : "Sale price";
    prices.push(`${t(locale, sale)}: ${number(item.salePrice)} ${item.saleCurrency}`);
  }
  if (item.showPrice && item.rentPrice != null && item.rentCurrency) {
    const months = item.rentTermMonths;
    const term = !months ? "" : months === 1 ? (ar ? "شهرياً" : "per month")
      : ar ? `لكل ${months} ${months <= 10 ? "أشهر" : "شهراً"}` : `per ${months} months`;
    prices.push(`${t(locale, "Rent")}: ${number(item.rentPrice)} ${item.rentCurrency} ${term}`.trim());
  }
  const contact = item.showContact ? [item.contactName, item.contactPhone].filter(Boolean).join(" · ") : "";
  const type = label && label !== "Other" ? t(locale, label) : "";
  const headline = [type, offer].filter(Boolean).join(" · ");
  return [
    [item.title, headline, location.join(ar ? "، " : ", ")].filter(Boolean).join("\n"),
    facts.join("\n"), prices.join("\n"), contact,
  ].filter(Boolean).join("\n\n");
}
