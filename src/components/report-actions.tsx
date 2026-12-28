"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "./locale-provider";
import type { ReportStatus } from "@/lib/reports";

export function ReportActions({ id, version, status, attached }: {
  id: string; version: number; status: ReportStatus; attached: boolean;
}) {
  const { locale } = useLocale();
  const ar = locale === "ar";
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState(false);

  function change(next: ReportStatus) {
    if (attached && !confirm(ar ? "سيتم حذف لقطة الشاشة نهائياً حتى لو أعدت فتح البلاغ. متابعة؟" :
      "This permanently deletes the screenshot, even if you reopen the report. Continue?")) return;
    setError(false);
    start(async () => {
      try {
        const response = await fetch("/api/admin/reports/" + id, { method: "PATCH",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: next, version }) });
        if (!response.ok) setError(true);
        router.refresh();
      } catch { setError(true); }
    });
  }

  return <div className="flex flex-wrap items-center gap-2">
    {status === "pending" ? <>
      <button className="ui-button" disabled={busy} onClick={() => change("resolved")}>{ar ? "تم الحل" : "Resolve"}</button>
      <button className="min-h-11 rounded-lg border border-line px-4 font-medium text-red-700 hover:border-red-700"
        disabled={busy} onClick={() => change("declined")}>{ar ? "رفض" : "Decline"}</button>
    </> : <button className="min-h-11 rounded-lg border border-line px-4 text-primary hover:border-primary"
      disabled={busy} onClick={() => change("pending")}>{ar ? "إعادة فتح" : "Reopen"}</button>}
    {error && <p role="alert" className="text-sm text-red-700">{ar ? "تعذر التحديث. حدّث الصفحة وحاول مجدداً." : "Update failed. Refresh and retry."}</p>}
  </div>;
}
