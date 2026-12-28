"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { digits } from "@/lib/listing-filters";
import { useLocale } from "./locale-provider";

export function ExchangeRateSetting({ current }: { current: { rate: number; updatedAt: string } | null }) {
  const { locale, t } = useLocale();
  const ar = locale === "ar";
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return <form className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-line py-4"
    onSubmit={async e => {
      e.preventDefault();
      const rate = Number(digits(String(new FormData(e.currentTarget).get("rate"))));
      if (!Number.isFinite(rate) || rate <= 0 || rate > 1e9) return setMessage(ar ? "أدخل سعراً صحيحاً" : "Enter a valid rate.");
      setBusy(true);
      try {
        const response = await fetch("/api/admin/exchange-rate", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rate }) });
        if (!response.ok) throw Error();
        setMessage(t("Changes saved"));
        router.refresh();
      } catch { setMessage(ar ? "تعذر الحفظ" : "Could not save rate."); }
      finally { setBusy(false); }
    }}>
    <div><label htmlFor="exchange-rate" className="font-semibold">{ar ? "سعر الصرف لجميع الوسطاء" : "Exchange rate for all brokers"}</label>
      <p className="text-xs text-muted">{current ? <>{ar ? "آخر تحديث: " : "Updated: "}
        {new Date(current.updatedAt.replace(" ", "T") + "Z").toLocaleString(locale, { timeZone: "Asia/Damascus", dateStyle: "medium", timeStyle: "short" })}</>
        : ar ? "التحويل بين العملات غير مفعّل" : "Currency conversion is off until a rate is set."}</p></div>
    <div className="flex flex-wrap items-center gap-2">
      <div dir="ltr" className="flex items-center gap-2 font-medium">1 USD =
        <input id="exchange-rate" name="rate" inputMode="decimal" required defaultValue={current?.rate} disabled={busy}
          onChange={() => setMessage("")} className="h-11 w-24 rounded-lg border px-2" /> SYP</div>
      <button className="ui-button" disabled={busy}>{ar ? "حفظ" : "Save"}</button>
      {message && <span role="status" className="text-sm">{message}</span>}
    </div>
  </form>;
}
