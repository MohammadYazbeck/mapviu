import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin-service";
import { AuthForm } from "@/components/auth-form";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ArrowLeft } from "lucide-react";

export default async function SignInPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect(isSuperAdmin(session.user.id) ? "/admin" : "/broker");
  const locale = await getLocale();

  return (
    <main className="min-h-dvh bg-[var(--ui-page)] text-[var(--ui-text)]">
      <header className="border-b border-[var(--ui-border)] bg-white px-4 py-3 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <Link href="/" aria-label="Open parcel map" className="inline-flex items-center">
            <Image src="/logo.png" width={178} height={55} alt="Mapivu" className="h-9 w-auto" priority />
          </Link>
          <LocaleSwitcher />
        </div>
      </header>
      <div className="mx-auto max-w-md px-4 pb-12 pt-10 sm:pt-16">
        <div className="rounded-md border border-[var(--ui-border)] bg-white px-5 py-7 sm:px-8 sm:py-9">
          <h1 className="text-2xl font-semibold">{t(locale, "Broker access")}</h1>
          <AuthForm />
        </div>
        <Link href="/" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[var(--ui-primary)] hover:underline">
          <ArrowLeft size={17} className="rtl:rotate-180" aria-hidden="true" />{t(locale, "Back to map")}
        </Link>
      </div>
    </main>
  );
}
