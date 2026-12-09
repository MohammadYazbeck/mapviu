"use client";

import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useLocale } from "@/components/locale-provider";

const inputClass = "mt-1.5 w-full rounded-md border border-[var(--ui-border)] bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--ui-primary)]";

function placeInVisibleViewport(dialog: HTMLDialogElement) {
  const viewport = window.visualViewport;
  const height = viewport?.height ?? window.innerHeight;
  const top = viewport?.offsetTop ?? 0;
  dialog.style.setProperty("--password-dialog-center", `${top + height / 2}px`);
  dialog.style.setProperty("--password-dialog-height", `${Math.max(160, height - 24)}px`);
}

export function ChangePasswordForm() {
  const { locale, t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    function updatePlacement() {
      if (dialog.current?.open) placeInVisibleViewport(dialog.current);
    }
    window.visualViewport?.addEventListener("resize", updatePlacement);
    window.visualViewport?.addEventListener("scroll", updatePlacement);
    window.addEventListener("resize", updatePlacement);
    return () => {
      window.visualViewport?.removeEventListener("resize", updatePlacement);
      window.visualViewport?.removeEventListener("scroll", updatePlacement);
      window.removeEventListener("resize", updatePlacement);
    };
  }, []);

  function open() {
    setError(""); setMessage("");
    dialog.current?.showModal();
    if (dialog.current) placeInVisibleViewport(dialog.current);
    closeButton.current?.focus();
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    if (newPassword !== String(data.get("confirmPassword") ?? "")) {
      setError(locale === "ar" ? "كلمتا المرور الجديدتان غير متطابقتين." : "New passwords do not match."); setBusy(false); return;
    }
    try {
      const result = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
      if (result.error) setError(result.error.message ?? "Could not change password.");
      else { form.reset(); setMessage(locale === "ar" ? "تم تغيير كلمة المرور وتسجيل الخروج من الجلسات الأخرى." : "Password changed. Other sessions were signed out."); }
    } catch {
      setError(locale === "ar" ? "تعذر تغيير كلمة المرور. حاول مرة أخرى." : "Could not change password. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return <>
    <button type="button" onClick={open}
      className="inline-flex min-h-11 w-full items-center justify-center rounded-md border border-[var(--ui-border)] bg-white px-4 text-sm font-semibold text-[var(--ui-primary-hover)] hover:border-[var(--ui-primary)] hover:bg-[var(--ui-primary-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-primary)] sm:w-auto">
      {t("Change password")}
    </button>
    <dialog ref={dialog} aria-labelledby={headingId}
      onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }}
      className="password-dialog fixed inset-x-0 bottom-auto m-auto w-[calc(100%-2rem)] max-w-md rounded-md border border-[var(--ui-border)] bg-white p-0 text-[var(--ui-text)] shadow-xl backdrop:bg-[var(--ui-text)]/55">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--ui-border)] bg-white px-4 py-3 sm:px-5">
        <h2 id={headingId} className="text-lg font-semibold">{t("Change password")}</h2>
        <button ref={closeButton} type="button" onClick={() => dialog.current?.close()} aria-label={t("Close")} title={t("Close")}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-[var(--ui-text-secondary)] hover:bg-[var(--ui-primary-subtle)] focus-visible:outline-2 focus-visible:outline-[var(--ui-primary)]">
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <form onSubmit={(event) => void submit(event)} className="workspace-form flex min-h-0 flex-col">
        <div className="password-dialog-fields grid min-h-0 gap-4 overflow-y-auto px-4 py-5 sm:px-5">
          <label className="text-sm font-medium">{t("Current password")}<input required name="currentPassword" type="password" autoComplete="current-password" className={inputClass} /></label>
          <label className="text-sm font-medium">{t("New password")}<input required name="newPassword" type="password" minLength={8} autoComplete="new-password" className={inputClass} /></label>
          <label className="text-sm font-medium">{t("Confirm new password")}<input required name="confirmPassword" type="password" minLength={8} autoComplete="new-password" className={inputClass} /></label>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {message && <p role="status" className="text-sm text-[var(--ui-primary-hover)]">{message}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[var(--ui-border)] bg-white px-4 py-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] sm:px-5">
          <button type="button" onClick={() => dialog.current?.close()} className="min-h-11 rounded-md border border-[var(--ui-border)] px-4 text-sm font-medium">{t("Cancel")}</button>
          <button disabled={busy} className="min-h-11 rounded-md bg-[var(--ui-text)] px-4 text-sm font-semibold text-white disabled:opacity-60">{t("Change password")}</button>
        </div>
      </form>
    </dialog>
  </>;
}
