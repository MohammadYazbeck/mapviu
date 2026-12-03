import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBrokerAccess } from "@/lib/broker-access";
import { getBrokerProfile } from "@/lib/broker-profile";
import { BrokerHeader } from "@/components/broker-header";
import { BrokerProfileForm } from "@/components/broker-profile-form";
import { BrokerProfilePhoto } from "@/components/broker-profile-photo";
import { getBrokerPhotoId } from "@/lib/broker-profile-photo";
import { ChangePasswordForm } from "@/components/change-password-form";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";

export default async function BrokerProfilePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const access = getBrokerAccess(session.user.id);
  if (access.state !== "active" && access.state !== "expired") redirect("/broker");
  const profile = getBrokerProfile(session.user.id);
  const photoId = getBrokerPhotoId(session.user.id);
  const locale = await getLocale();
  return <div className="workspace-shell">
    <BrokerHeader brokerAccess={access.state} />
    <main className="workspace-main">
      <div className="workspace-heading"><div>
        <Link href="/broker" className="workspace-kicker hover:underline">{t(locale, "Broker workspace")}</Link>
        <h1 className="workspace-title">{t(locale, "Contact profile")}</h1>
      </div></div>
      <p className="mt-2 text-sm text-[var(--ui-text-secondary)]">{locale === "ar" ? "ترث العقارات الجديدة بيانات التواصل هذه، ويمكن تعديلها لكل عقار." : "New listings inherit these contact details. Each listing can override them."}</p>
      {access.state === "expired" && <p className="mt-4 text-sm text-[var(--ui-warning)]">{locale === "ar" ? "انتهى الاشتراك. تعديل الملف متوقف مؤقتاً." : "Your subscription has expired. Profile changes are paused."}</p>}
      <BrokerProfilePhoto initialPhotoId={photoId} readOnly={access.state === "expired"} />
      <BrokerProfileForm initial={profile} fallbackName={session.user.name} readOnly={access.state === "expired"} />
      <section className="mt-12 border-t border-[var(--ui-border)] pt-6">
        <h2 className="text-base font-semibold">{t(locale, "Password")}</h2>
        <ChangePasswordForm />
      </section>
    </main>
  </div>;
}
