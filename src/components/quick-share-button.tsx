"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, Share2, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { ShareOptions, shareSettings } from "./share-options";
import { ShareActions } from "./share-actions";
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
  const { t, locale } = useLocale();
  const router = useRouter();
  const [publishedHere, setPublishedHere] = useState(false);
  const needsPublish = publicationState === "draft" && !publishedHere;
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [createdLink, setCreatedLink] = useState<ShareLink | null>(null);
  const link = createdLink ? window.location.origin + "/s/" + createdLink.token : "";
  const [copied, setCopied] = useState(false);

  const unavailable = readOnly ? "Sharing is unavailable while your subscription is inactive."
    : status === "archived" ? "Restore this listing before sharing."
    : dataVersion === 0 ? "Review and save this listing before sharing."
    : !hasPhoto ? "Add at least one photo before sharing."
    : null;

  const action = t(needsPublish && !unavailable ? "Publish and share" : "Share listing");

  function open() {
    setError("");
    setCreatedLink(null);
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
        body: JSON.stringify(shareSettings(data)),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not create link.");
      const created = result as ShareLink;
      const url = `${window.location.origin}/s/${created.token}`;
      setCreatedLink(created);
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
        </div> : createdLink ? <div>
          <p role="status" className="flex items-center gap-2 text-sm font-medium text-[var(--ui-primary-hover)]"><Check size={17} aria-hidden="true" />{t(copied ? "Link created and copied." : "Link created.")}</p>
          <label className="mt-4 block text-sm font-medium" htmlFor={`${headingId}-url`}>{t("Client link")}</label>
          <input id={`${headingId}-url`} value={link} readOnly onFocus={(event) => event.currentTarget.select()} dir="ltr"
            className="mt-1.5 min-h-11 w-full rounded-md border border-[var(--ui-border)] bg-[var(--ui-page)] px-3 text-sm" />
          <div className="mt-3 flex flex-wrap gap-2">
            <ShareActions key={locale} path={"/s/" + createdLink.token} description={createdLink.descriptions[locale]} expiresAt={createdLink.expiresAt} />
            <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--ui-border)] px-4 text-sm font-semibold text-[var(--ui-primary-hover)] hover:bg-[var(--ui-primary-subtle)]">
              <ExternalLink size={16} aria-hidden="true" />{t("Open link")}
            </a>
          </div>
        </div> : <form onSubmit={(event) => void create(event)}>
          {needsPublish && <p className="mb-4 text-sm text-[var(--ui-text-secondary)]">{t("Publishing enables client links. It does not make the listing public.")}</p>}
          <ShareOptions listingId={listingId} busy={busy} needsPublish={needsPublish} />
        </form>}
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        {!unavailable && <Link href={`/broker/listings/${listingId}`} className="mt-4 inline-block text-sm font-medium text-[var(--ui-primary-hover)] underline-offset-2 hover:underline">{t("Manage links")}</Link>}
      </div>
    </dialog>
  </>;
}
