import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin-service";
import { AuthForm } from "@/components/auth-form";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { PublicHeader } from "@/components/public-header";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect(isSuperAdmin(session.user.id) ? "/admin" : "/broker");
  const locale = await getLocale();
  const { mode } = await searchParams;

  return (
    <div className="access-page">
      <PublicHeader />
      <main className="access-content">
          <h1>{t(locale, "Broker access")}</h1>
          <AuthForm initialMode={mode === "register" ? "register" : "sign-in"} support={process.env.SUPPORT_WHATSAPP?.replace(/\D/g, "")} />
      </main>
    </div>
  );
}
