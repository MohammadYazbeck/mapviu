import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBrokerAccess } from "@/lib/broker-access";
import { getBrokerProfile } from "@/lib/broker-profile";
import { BrokerHeader } from "@/components/broker-header";
import { BrokerProfileForm } from "@/components/broker-profile-form";
import { BrokerProfilePhoto } from "@/components/broker-profile-photo";
import { BrokerCoverPhoto } from "@/components/broker-cover-photo";
import { getBrokerCoverPhotoId, getBrokerPhotoId } from "@/lib/broker-profile-photo";
import { ChangePasswordForm } from "@/components/change-password-form";
import { ReportProblem } from "@/components/report-problem";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { SignOutButton } from "@/components/sign-out-button";
import { InstallAppSettings } from "@/components/install-app-provider";

export default async function BrokerProfilePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const access = getBrokerAccess(session.user.id);
  if (access.state !== "active" && access.state !== "expired") redirect("/broker");
  const profile = getBrokerProfile(session.user.id);
  const photoId = getBrokerPhotoId(session.user.id);
  const coverId = getBrokerCoverPhotoId(session.user.id);
  const locale = await getLocale();
  return <div className="workspace-shell">
    <BrokerHeader brokerAccess={access.state} />
    <main className="workspace-main">
      <div className="workspace-heading"><div>
        <Link href="/broker" className="workspace-kicker hover:underline">{t(locale, "Broker workspace")}</Link>
        <h1 className="workspace-title">{t(locale, "Account")}</h1>
      </div></div>
      <BrokerCoverPhoto initialCoverId={coverId} readOnly={access.state === "expired"} />
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.8fr)]">
        <section className="min-w-0" aria-label={t(locale, "Contact profile")}>
          {access.state === "expired" && <p className="mb-5 text-sm text-[var(--ui-warning)]">{locale === "ar" ? "انتهى الاشتراك. تعديل الملف متوقف مؤقتاً." : "Your subscription has expired. Profile changes are paused."}</p>}
          <BrokerProfilePhoto initialPhotoId={photoId} readOnly={access.state === "expired"} framed={false}
            accountIdentity={{ name: access.organizationName, email: session.user.loginPhone || session.user.email }} />
          <section className="mt-6 border-y border-[var(--ui-border)] bg-white px-1 lg:hidden" aria-labelledby="account-settings-heading">
            <h2 id="account-settings-heading" className="pt-4 text-base font-semibold">{t(locale, "Settings")}</h2>
            <div className="flex min-h-16 items-center justify-between gap-4 border-b border-[var(--ui-border)]">
              <span className="text-sm font-medium">{t(locale, "Language")}</span>
              <LocaleSwitcher />
            </div>
            <InstallAppSettings />
            <div className="flex min-h-16 items-center"><SignOutButton showLabel /></div>
          </section>
          <BrokerProfileForm initial={profile} fallbackName={session.user.name} readOnly={access.state === "expired"} />
        </section>
        <section className="flex min-w-0 flex-wrap gap-3 border-t border-line pt-6 lg:justify-end lg:border-t-0 lg:pt-0" aria-label={t(locale, "Settings")}>
          <ReportProblem />
          <ChangePasswordForm />
        </section>
      </div>
    </main>
  </div>;
}
