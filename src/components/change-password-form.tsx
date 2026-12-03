"use client";

import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { useLocale } from "@/components/locale-provider";

const inputClass = "mt-1.5 w-full rounded-md border border-[var(--ui-border)] bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--ui-primary)]";

export function ChangePasswordForm() {
  const { locale, t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    if (newPassword !== String(data.get("confirmPassword") ?? "")) {
      setError(locale === "ar" ? "كلمتا المرور الجديدتان غير متطابقتين." : "New passwords do not match."); setBusy(false); return;
    }
    const result = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
    if (result.error) setError(result.error.message ?? "Could not change password.");
    else { form.reset(); setMessage(locale === "ar" ? "تم تغيير كلمة المرور وتسجيل الخروج من الجلسات الأخرى." : "Password changed. Other sessions were signed out."); }
    setBusy(false);
  }
  return <form onSubmit={(event) => void submit(event)} className="workspace-form mt-4 grid max-w-2xl gap-5 sm:grid-cols-2">
    <label className="text-sm font-medium sm:col-span-2">{t("Current password")}<input required name="currentPassword" type="password" autoComplete="current-password" className={inputClass} /></label>
    <label className="text-sm font-medium">{t("New password")}<input required name="newPassword" type="password" minLength={8} autoComplete="new-password" className={inputClass} /></label>
    <label className="text-sm font-medium">{t("Confirm new password")}<input required name="confirmPassword" type="password" minLength={8} autoComplete="new-password" className={inputClass} /></label>
    {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
    {message && <p role="status" className="text-sm text-[var(--ui-primary-hover)] sm:col-span-2">{message}</p>}
    <button disabled={busy} className="w-fit rounded-md bg-[var(--ui-text)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{t("Change password")}</button>
  </form>;
}
