import type { Locale } from "@/lib/locale";

export function ListingModified({ updatedAt, locale }: { updatedAt: string; locale: Locale }) {
  const date = new Date(updatedAt.replace(" ", "T") + "Z");
  if (Number.isNaN(date.getTime())) return null;
  const formatted = date.toLocaleDateString(locale === "ar" ? "ar-SY" : "en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Damascus",
  });
  return <span className="block text-xs font-normal text-muted">
    {locale === "ar" ? "آخر تعديل: " : "Last modified: "}
    <time dateTime={date.toISOString()}>{formatted}</time>
  </span>;
}
