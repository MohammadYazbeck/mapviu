import Link from "next/link";
import { PublicHeader } from "@/components/public-header";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";

export default async function NotFound() {
  const locale = await getLocale();
  return <>
    <PublicHeader />
    <main className="access-content">
      <p className="mb-2 text-sm font-semibold text-primary">404</p>
      <h1>{t(locale, "Page not found")}</h1>
      <Link className="ui-button mt-6" href="/">{t(locale, "Home")}</Link>
    </main>
  </>;
}
