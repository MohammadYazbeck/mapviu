"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, ExternalLink, Share2, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import type { ShareLink } from "@/lib/share-service";

export function QuickShareButton({ listingId, title, publicationState, version, status, hasPhoto, dataVersion, readOnly, compact = false }: {
  version: number;
  listingId: string;
  title: string;
  publicationState: string;
  status: string;
  hasPhoto: boolean;
  dataVersion: number;
  readOnly: boolean;
  compact?: boolean;
}) {
  const { t } = useLocale();
  const router = useRouter();
  const [publishedHere, setPublishedHere] = useState(false);
  const needsPublish = publicationState === "draft" && !publishedHere;
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);

  const unavailable = readOnly ? "Sharing is unavailable while your subscription is inactive."
    : status === "archived" ? "Restore this listing before sharing."
    : dataVersion === 0 ? "Review and save this listing before sharing."
    : !hasPhoto ? "Add at least one photo before sharing."
    : null;

  const action = t(needsPublish && !unavailable ? "Publish and share" : "Share listing");

  function open() {
    setError("");
    setLink("");
    setCopied(false);
    dialog.current?.showModal();
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      if (needsPublish) {
        const publish = await fetch(`/api/broker/listings/${listingId}/publish`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expectedVersion: version }),
        });
        if (!publish.ok) {
          if (publish.status === 409) router.refresh();
          throw new Error(t("Could not publish. Refresh and review the listing."));
        }
        setPublishedHere(true);
      }
      const response = await fetch(`/api/broker/listings/${listingId}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hours: Number(data.get("hours")), showPrice: data.has("showPrice"), showContact: data.has("showContact") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not create link.");
      const created = result as ShareLink;
      const url = `${window.location.origin}/s/${created.token}`;
      setLink(url);
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      } catch {
        setCopied(false);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create link.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setError("");
    } catch {
      setError(t("Could not copy link. Select and copy it manually."));
    }
  }

  return <>
    <button type="button" onClick={open} aria-label={`${action}: ${title}`} title={action}
      className={compact
        ? "inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--ui-border)] bg-white text-[var(--ui-text)] shadow-sm transition-colors hover:bg-[var(--ui-primary-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)]"
        : "inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--ui-primary)] bg-white px-2.5 text-xs font-semibold text-[var(--ui-primary-hover)] transition-colors hover:bg-[var(--ui-primary-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-accent)] sm:text-sm"}>
      <Share2 size={compact ? 17 : 15} aria-hidden="true" />{!compact && action}
    </button>
    <dialog ref={dialog} aria-labelledby={headingId}
      onClose={() => {
        // Refresh after dismissal so the draft filter cannot remove the newly created link.
        if (publishedHere) router.refresh();
      }}
      onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-md border border-[var(--ui-border)] bg-white p-0 text-[var(--ui-text)] shadow-xl backdrop:bg-[var(--ui-text)]/60">
      <div className="flex items-start justify-between gap-3 border-b border-[var(--ui-border)] px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <h2 id={headingId} className="text-lg font-semibold">{t("Share listing")}</h2>
          <p className="mt-1 break-words text-sm text-[var(--ui-text-secondary)]">{title}</p>
        </div>
        <button type="button" onClick={() => dialog.current?.close()} aria-label={t("Close")} title={t("Close")}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-[var(--ui-text-secondary)] hover:bg-[var(--ui-primary-subtle)]">
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-5">
        {unavailable ? <div>
          <p className="text-sm text-[var(--ui-text-secondary)]">{t(unavailable)}</p>
          <Link href={`/broker/listings/${listingId}`} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-md bg-[var(--ui-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)]">
            {t("Open listing")}<ExternalLink size={16} aria-hidden="true" />
          </Link>
        </div> : link ? <div>
          <p role="status" className="flex items-center gap-2 text-sm font-medium text-[var(--ui-primary-hover)]"><Check size={17} aria-hidden="true" />{t(copied ? "Link created and copied." : "Link created.")}</p>
          <label className="mt-4 block text-sm font-medium" htmlFor={`${headingId}-url`}>{t("Client link")}</label>
          <input id={`${headingId}-url`} value={link} readOnly onFocus={(event) => event.currentTarget.select()} dir="ltr"
            className="mt-1.5 min-h-11 w-full rounded-md border border-[var(--ui-border)] bg-[var(--ui-page)] px-3 text-sm" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void copy()} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[var(--ui-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)]">
              <Copy size={16} aria-hidden="true" />{t("Copy")}
            </button>
            <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--ui-border)] px-4 text-sm font-semibold text-[var(--ui-primary-hover)] hover:bg-[var(--ui-primary-subtle)]">
              <ExternalLink size={16} aria-hidden="true" />{t("Open link")}
            </a>
          </div>
        </div> : <form onSubmit={(event) => void create(event)}>
          {needsPublish && <p className="mb-4 text-sm text-[var(--ui-text-secondary)]">{t("Publishing enables client links. It does not make the listing public.")}</p>}
          <label className="block text-sm font-medium">{t("Expires after")}
            <select name="hours" defaultValue="168" className="mt-1.5 min-h-11 w-full rounded-md border border-[var(--ui-border)] bg-white px-3 text-sm">
              <option value="1">{t("1 hour")}</option><option value="24">{t("1 day")}</option><option value="168">{t("7 days")}</option>
            </select>
          </label>
          <div className="mt-4 divide-y divide-[var(--ui-border)] border-y border-[var(--ui-border)]">
            <label className="flex min-h-12 items-center justify-between gap-3 text-sm font-medium"><span>{t("Show price")}</span><input name="showPrice" type="checkbox" defaultChecked className="h-4 w-4 accent-[var(--ui-primary)]" /></label>
            <label className="flex min-h-12 items-center justify-between gap-3 text-sm font-medium"><span>{t("Show contact")}</span><input name="showContact" type="checkbox" defaultChecked className="h-4 w-4 accent-[var(--ui-primary)]" /></label>
          </div>
          <button disabled={busy} className="mt-5 min-h-11 w-full rounded-md bg-[var(--ui-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)] disabled:opacity-60">
            {t(busy ? "Please wait..." : needsPublish ? "Publish and create link" : "Create link")}
          </button>
        </form>}
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        {!unavailable && <Link href={`/broker/listings/${listingId}`} className="mt-4 inline-block text-sm font-medium text-[var(--ui-primary-hover)] underline-offset-2 hover:underline">{t("Manage links")}</Link>}
      </div>
    </dialog>
  </>;
}
