"use client";

import { useRef, useState, type FormEvent } from "react";
import { CheckCircle2, Paperclip, X } from "lucide-react";
import { categories, descriptionLimit, screenshotLimit } from "@/lib/reports";
import { useLocale } from "./locale-provider";

export function ReportProblem() {
  const { locale, t } = useLocale();
  const ar = locale === "ar";
  const title = ar ? "الإبلاغ عن مشكلة" : "Report a problem";
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileError = ar ? "اختر صورة PNG أو JPEG أو WebP بحجم لا يتجاوز 5 ميغابايت." : "Choose one PNG, JPEG or WebP image up to 5 MB.";
  const invalid = ar ? "اختر الفئة واكتب وصفاً للمشكلة." : "Choose a category and describe the problem.";
  const failed = ar ? "تعذر إرسال البلاغ. حاول مجدداً." : "Report not sent. Please try again.";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!String(data.get("description")).trim()) return setError(invalid);
    if (!file) data.delete("screenshot");
    setBusy(true);
    setError("");
    try {
      const result = await fetch("/api/broker/reports", { method: "POST", body: data });
      if (result.status === 201) setSent(true);
      else setError([413, 415].includes(result.status) ? fileError : result.status === 400 ? invalid : failed);
    } catch { setError(failed); }
    finally { setBusy(false); }
  }

  return <>
    <button type="button" className="min-h-11 w-full rounded-md border border-line bg-white px-4 font-semibold text-primary hover:border-primary sm:w-auto"
      onClick={() => { setSent(false); setError(""); setFile(""); dialog.current?.showModal(); }}>{title}</button>
    <dialog ref={dialog} aria-labelledby="report-heading" onCancel={e => { if (busy) e.preventDefault(); }}
      onClose={e => e.currentTarget.querySelector("form")?.reset()}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl bg-white p-5 text-inherit backdrop:bg-black/40">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold" id="report-heading">{title}</h2>
        <button type="button" className="grid size-10 place-items-center rounded-lg hover:bg-primary-subtle" disabled={busy}
          onClick={() => dialog.current?.close()} title={t("Close")} aria-label={t("Close")}><X size={19} /></button>
      </div>
      {sent ? <div role="status" className="space-y-5">
        <p className="flex items-center gap-2 text-primary"><CheckCircle2 size={20} />{ar ? "تم إرسال البلاغ إلى الإدارة." : "Your report was sent to the admin."}</p>
        <button className="ui-button w-full" onClick={() => dialog.current?.close()}>{ar ? "تم" : "Done"}</button>
      </div> : <form onSubmit={submit}>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <label className="block font-medium">{ar ? "الفئة" : "Category"}
            <select required name="category" defaultValue="" className="mt-1 block min-h-11 w-full rounded-lg border px-3">
              <option value="" disabled>{ar ? "اختر الفئة" : "Choose a category"}</option>
              {Object.entries(categories).map(([key, labels]) => <option value={key} key={key}>{labels[ar ? 1 : 0]}</option>)}
            </select>
          </label>
          <label className="block font-medium">{ar ? "الوصف" : "Description"}
            <textarea required name="description" rows={4} maxLength={descriptionLimit} dir="auto"
              className="mt-1 block w-full resize-y rounded-lg border p-3" />
          </label>
          <input ref={input} hidden type="file" name="screenshot" accept="image/png,image/jpeg,image/webp"
            onChange={e => {
              const selected = e.target.files?.[0];
              if (selected && selected.size > screenshotLimit) {
                e.target.value = ""; setFile(""); setError(fileError); return;
              }
              setError(""); setFile(selected?.name ?? "");
            }} />
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => input.current?.click()} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border border-dashed border-line px-3 text-primary hover:border-primary">
              <Paperclip size={16} className="shrink-0" /><span className="truncate">{file || (ar ? "لقطة شاشة (اختياري)" : "Attach screenshot (optional)")}</span>
            </button>
            {file && <button type="button" className="grid size-11 place-items-center" aria-label={ar ? "إزالة الصورة" : "Remove screenshot"}
              title={ar ? "إزالة الصورة" : "Remove screenshot"} onClick={() => { input.current!.value = ""; setFile(""); setError(""); }}><X size={18} /></button>}
          </div>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button type="submit" className="ui-button w-full" disabled={busy}>{busy ? ar ? "جارٍ الإرسال…" : "Sending…" : ar ? "إرسال البلاغ" : "Send report"}</button>
        </fieldset>
      </form>}
    </dialog>
  </>;
}
