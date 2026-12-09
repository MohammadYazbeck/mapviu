"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/locale-provider";

export function AdminPendingActions({ organizationId, organizationName }: {
  organizationId: string; organizationName: string;
}) {
  const { t } = useLocale();
  const router = useRouter();
  const [blocking, setBlocking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function change(nextStatus: "active" | "banned", reasonText: string) {
    const prompt = nextStatus === "active"
      ? `${t("Approve")} ${organizationName}?`
      : `${t("Block")} ${organizationName}? ${t("Blocking is permanent.")}`;
    if (!window.confirm(prompt)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/organizations/${encodeURIComponent(organizationId)}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedStatus: "pending", nextStatus, reason: reasonText }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? t("Could not change status."));
      setBlocking(false);
      setReason("");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Could not change status."));
    } finally {
      setBusy(false);
    }
  }

  function submitBlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void change("banned", reason.trim());
  }

  return <div className="min-w-0">
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      <button type="button" disabled={busy} onClick={() => void change("active", "")}
        className="min-h-11 rounded-md bg-[var(--ui-primary)] px-3 text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)] disabled:opacity-60 sm:min-h-10">
        {t("Approve")}
      </button>
      <button type="button" disabled={busy} onClick={() => { setBlocking((value) => !value); setError(""); }}
        className="min-h-11 rounded-md border border-[var(--ui-border)] bg-white px-3 text-sm font-medium text-[var(--ui-text)] hover:border-[var(--ui-error)] disabled:opacity-60 sm:min-h-10">
        {t("Block")}
      </button>
    </div>
    {blocking && <form onSubmit={submitBlock} className="mt-3 max-w-sm">
      <label className="block text-xs font-medium text-[var(--ui-text-secondary)]">{t("Reason for blocking")}
        <textarea required minLength={5} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} rows={2}
          className="mt-1 w-full resize-y rounded-md border border-[var(--ui-border)] bg-white px-3 py-2 text-sm text-[var(--ui-text)] focus:border-[var(--ui-primary)]" />
      </label>
      <div className="mt-2 flex gap-2">
        <button disabled={busy} className="min-h-10 rounded-md bg-[var(--ui-text)] px-3 text-sm font-medium text-white disabled:opacity-60">{t("Confirm block")}</button>
        <button type="button" onClick={() => { setBlocking(false); setReason(""); }} className="min-h-10 px-2 text-sm text-[var(--ui-text-secondary)]">{t("Cancel")}</button>
      </div>
    </form>}
    {error && <p role="alert" className="mt-2 text-sm text-[var(--ui-error)]">{error}</p>}
  </div>;
}
