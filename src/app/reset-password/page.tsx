"use client";

import { useState } from "react";
import { PublicHeader } from "@/components/public-header";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { useLocale } from "@/components/locale-provider";

export default function ResetPasswordPage() {
  const { locale, t } = useLocale();
  const ar = locale === "ar";
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  return <div className="access-page"><PublicHeader /><main className="access-content">
    <h1 className="mb-6 text-2xl font-semibold">{ar ? "إعادة تعيين كلمة المرور" : "Reset password"}</h1>
    {done ? <p role="status">{ar ? "تم تغيير كلمة المرور. سجّل الدخول من جديد." : "Password changed. Sign in again."}</p> :
      <form className="workspace-form grid gap-4" onSubmit={async event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const newPassword = String(data.get("password"));
        if (newPassword !== data.get("confirm")) return setError(ar ? "كلمتا المرور غير متطابقتين" : "Passwords do not match.");
        setBusy(true);
        try {
          const result = await authClient.resetPassword({ token: location.hash.slice(1), newPassword });
          if (result.error) throw Error();
          history.replaceState(null, "", location.pathname);
          setDone(true);
        } catch { setError(ar ? "تعذّر تغيير كلمة المرور. تحقق من الرابط أو اطلب رابطاً جديداً." : "Reset failed. Check your link or request a new one."); }
        finally { setBusy(false); }
      }}>
        {["password", "confirm"].map((name, index) => <label key={name}>
          {index ? ar ? "تأكيد كلمة المرور" : "Confirm password" : ar ? "كلمة المرور الجديدة" : "New password"}
          <input required type="password" autoComplete="new-password" name={name} minLength={8} maxLength={128} className="mt-2 block w-full rounded-md border p-3" />
        </label>)}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="ui-button">{busy ? t("Please wait...") : ar ? "حفظ كلمة المرور" : "Save password"}</button>
      </form>}
    <Link href="/sign-in" className="mt-6 inline-block text-[var(--ui-primary)]">{t("Sign in")}</Link>
  </main></div>;
}
