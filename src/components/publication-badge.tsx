import { t, type Locale } from "@/lib/locale";

export function PublicationBadge({ state, locale }: { state: string; locale: Locale }) {
  const published = state === "published";
  return <span className="publication-badge" data-state={state}>
    {t(locale, published ? "Published" : "Draft")}
    <span aria-hidden="true">&middot;</span>
    {t(locale, published ? "Link only" : "Private")}
  </span>;
}
