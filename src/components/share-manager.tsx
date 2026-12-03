"use client";

import { FormEvent, useEffect, useState } from "react";
import { Copy as CopyIcon, ExternalLink } from "lucide-react";
import type { ShareLink } from "@/lib/share-service";
import { useLocale } from "@/components/locale-provider";

export function ShareManager({ listingId, initial, readOnly = false, published = true }: {
  listingId: string; initial: ShareLink[]; readOnly?: boolean; published?: boolean;
}) {
  const { locale, t } = useLocale();
  const [links, setLinks] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch(`/api/broker/listings/${listingId}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hours: Number(data.get("hours")), showPrice: data.has("showPrice"), showContact: data.has("showContact") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not create link.");
      setLinks((current) => [result as ShareLink, ...current]);
      setMessage(locale === "ar" ? "تم إنشاء الرابط." : "Link created.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create link.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(linkId: string) {
    if (!window.confirm(locale === "ar" ? "إلغاء هذا الرابط؟ سيتوقف فوراً." : "Revoke this link? It will stop working immediately.")) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/broker/listings/${listingId}/shares/${linkId}`, { method: "DELETE" });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error ?? "Could not revoke link.");
      }
      setLinks((current) => current.map((link) => link.id === linkId ? { ...link, revokedAt: new Date().toISOString(), unavailable: true } : link));
      setMessage(locale === "ar" ? "تم إلغاء الرابط." : "Link revoked.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not revoke link.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(token: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/s/${token}`);
      setMessage(locale === "ar" ? "تم نسخ الرابط." : "Link copied.");
      setError("");
    } catch {
      setError("Could not copy link.");
    }
  }

  return <section className="mt-10 max-w-3xl border-t border-[var(--ui-border)] pt-6" aria-labelledby="share-heading">
    <h2 id="share-heading" className="text-base font-semibold">{t("Share links")}</h2>
    {!published && !readOnly && <p className="mt-3 text-sm text-[var(--ui-text-secondary)]">{locale === "ar" ? "انشر العقار بعد إضافة صورة لإنشاء رابط عميل." : "Publish the listing after adding a photo to create a client link."}</p>}
    {!readOnly && published && <form onSubmit={create} className="workspace-form mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
      <label className="block text-sm font-medium">{t("Expires after")}
        <select name="hours" defaultValue="168" className="mt-1.5 w-full rounded-md border border-[var(--ui-border)] bg-white px-3 py-2 text-sm sm:w-40">
          <option value="1">{t("1 hour")}</option><option value="24">{t("1 day")}</option><option value="168">{t("7 days")}</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm font-medium"><input name="showPrice" type="checkbox" defaultChecked />{t("Show price")}</label>
      <label className="flex items-center gap-2 text-sm font-medium"><input name="showContact" type="checkbox" defaultChecked />{t("Show contact")}</label>
      <button disabled={busy} className="min-h-11 rounded-md bg-[var(--ui-primary)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{t(busy ? "Please wait..." : "Create link")}</button>
    </form>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="mt-3 text-sm text-[var(--ui-primary-hover)]">{message}</p>}
    {links.length === 0 ? <p className="mt-5 text-sm text-[var(--ui-text-secondary)]">{t("No share links yet.")}</p> :
      <ul className="mt-5 divide-y divide-[var(--ui-border)]">
        {links.map((link) => {
          const unavailable = link.unavailable || Date.parse(link.expiresAt) <= now;
          return <li key={link.id} className="py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">{t(unavailable ? "Unavailable" : "Active link")}</p>
                <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">{t("Expires")} {new Date(link.expiresAt).toLocaleString(locale === "ar" ? "ar-SY" : "en-US")} | {link.viewCount} {t("views")} | {t("Price")} {t(link.showPrice ? "shown" : "hidden")} | {t("Contact")} {t(link.showContact ? "shown" : "hidden")}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-sm font-medium">
                {!unavailable && <a href={`/s/${link.token}`} target="_blank" rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-1 text-[var(--ui-primary)] hover:underline">
                  <ExternalLink size={15} aria-hidden="true" />{t("Open link")}
                </a>}
                {!unavailable && <button type="button" onClick={() => void copy(link.token)} className="inline-flex min-h-10 items-center gap-1 text-[var(--ui-primary)] hover:underline">
                  <CopyIcon size={15} aria-hidden="true" />{t("Copy")}
                </button>}
                {!readOnly && !link.revokedAt && <button type="button" disabled={busy} onClick={() => void revoke(link.id)} className="min-h-10 text-red-700 hover:underline disabled:opacity-60">{t("Revoke")}</button>}
              </div>
            </div>
          </li>;
        })}
      </ul>}
  </section>;
}
