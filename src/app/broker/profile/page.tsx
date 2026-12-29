import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBrokerAccess } from "@/lib/broker-access";
import { getBrokerProfile } from "@/lib/broker-profile";
import { BrokerHeader } from "@/components/broker-header";
import { BrokerProfileForm } from "@/components/broker-profile-form";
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
    <main className="workspace-main account-main">
      <h1 className="workspace-title">{t(locale, "Account")}</h1>
      {access.state === "expired" && <p className="mt-4 text-sm text-[var(--ui-warning)]">{locale === "ar" ? "انتهى الاشتراك. تعديل الملف متوقف مؤقتاً." : "Your subscription has expired. Profile changes are paused."}</p>}
      <div className="account-layout">
        <BrokerCoverPhoto initialCoverId={coverId} initialPhotoId={photoId} readOnly={access.state === "expired"}
          identity={{ name: access.organizationName, email: session.user.loginPhone || session.user.email }} />
        <section className="account-contact" aria-label={t(locale, "Contact profile")}>
          <BrokerProfileForm initial={profile} fallbackName={session.user.name} readOnly={access.state === "expired"} />
        </section>
        <section className="account-settings" aria-labelledby="account-settings-heading">
          <h2 id="account-settings-heading" className="mb-1 text-base font-semibold">{t(locale, "Settings")}</h2>
          <div className="flex min-h-14 items-center justify-between gap-4 lg:hidden">
            <span className="text-sm font-medium">{t(locale, "Language")}</span>
            <LocaleSwitcher inline />
          </div>
          <div className="lg:hidden"><InstallAppSettings /></div>
          <ChangePasswordForm />
          <ReportProblem />
          <div className="flex min-h-14 items-center border-t border-line lg:hidden"><SignOutButton showLabel /></div>
        </section>
      </div>
    </main>
  </div>;
}
