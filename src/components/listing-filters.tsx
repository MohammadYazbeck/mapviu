"use client";

import { useRef } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import type { ListingStatus } from "@/lib/listing-service";

const statuses = ["all", "available", "sold", "rented", "archived"] as const;
const publications = ["all", "draft", "published"] as const;

export function ListingFilters({ query, status, publication }: {
  query: string; status: ListingStatus | "all"; publication: "all" | "draft" | "published";
}) {
  const { t } = useLocale();
  const sheet = useRef<HTMLDialogElement>(null);

  return <>
    <div className="mt-5 flex gap-2 border-y border-[var(--ui-border)] py-3 sm:hidden">
      <form action="/broker/listings" className="flex min-w-0 flex-1">
        <label className="sr-only" htmlFor="mobile-listing-search">{t("Search")}</label>
        <input id="mobile-listing-search" name="q" type="search" defaultValue={query} maxLength={100}
          placeholder={t("Listing title")} className="min-h-11 min-w-0 flex-1 rounded-s-md border border-e-0 border-[var(--ui-border)] bg-white px-3 text-sm" />
        <input type="hidden" name="status" value={status} />
        <input type="hidden" name="publication" value={publication} />
        <button aria-label={t("Search")} title={t("Search")} className="flex min-h-11 w-11 shrink-0 items-center justify-center rounded-e-md border border-[var(--ui-border)] bg-white text-[var(--ui-primary)]">
          <Search size={19} aria-hidden="true" />
        </button>
      </form>
      <button type="button" onClick={() => sheet.current?.showModal()} aria-label={t("Filter listings")} title={t("Filter listings")}
        className={`flex min-h-11 w-11 shrink-0 items-center justify-center rounded-md border bg-white ${status === "all" && publication === "all" ? "border-[var(--ui-border)] text-[var(--ui-primary)]" : "border-[var(--ui-accent)] text-[var(--ui-warning)]"}`}>
        <SlidersHorizontal size={19} aria-hidden="true" />
      </button>
    </div>
    <dialog ref={sheet} aria-labelledby="listing-filter-heading" data-mobile-sheet
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-md bg-white p-0 text-[var(--ui-text)] shadow-xl backdrop:bg-[var(--ui-text)]/55 sm:hidden">
      <div className="border-b border-[var(--ui-border)] px-4 py-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="listing-filter-heading" className="text-lg font-semibold">{t("Filter listings")}</h2>
          <button type="button" onClick={() => sheet.current?.close()} aria-label={t("Close")} title={t("Close")}
            className="flex h-10 w-10 items-center justify-center text-[var(--ui-text-secondary)]"><X size={20} aria-hidden="true" /></button>
        </div>
      </div>
      <form action="/broker/listings" className="px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4">
        <input type="hidden" name="q" value={query} />
        <fieldset>
          <legend className="text-sm font-semibold text-[var(--ui-text-secondary)]">{t("Status")}</legend>
          <div className="mt-2 divide-y divide-[var(--ui-border)]">
            {statuses.map((item) => <label key={item} className="flex min-h-12 items-center justify-between gap-3 text-sm font-medium">
              <span>{t(item[0].toUpperCase() + item.slice(1))}</span>
              <input name="status" type="radio" value={item} defaultChecked={status === item} className="accent-[var(--ui-primary)]" />
            </label>)}
          </div>
        </fieldset>
        <fieldset className="mt-4">
          <legend className="text-sm font-semibold text-[var(--ui-text-secondary)]">{t("Publication")}</legend>
          <div className="mt-2 divide-y divide-[var(--ui-border)]">
            {publications.map((item) => <label key={item} className="flex min-h-12 items-center justify-between gap-3 text-sm font-medium">
              <span>{t(item[0].toUpperCase() + item.slice(1))}</span>
              <input name="publication" type="radio" value={item} defaultChecked={publication === item} className="accent-[var(--ui-primary)]" />
            </label>)}
          </div>
        </fieldset>
        <button className="mt-5 min-h-12 w-full rounded-md bg-[var(--ui-primary)] px-4 text-sm font-semibold text-white">{t("Apply")}</button>
      </form>
    </dialog>
    <form action="/broker/listings" className="mt-7 hidden gap-3 border-y border-[var(--ui-border)] py-4 sm:flex sm:items-end">
      <label className="min-w-0 flex-1 text-xs font-medium text-[var(--ui-text-secondary)]">{t("Search")}
        <input name="q" type="search" defaultValue={query} maxLength={100} placeholder={t("Listing title")}
          className="mt-1 w-full rounded-md border border-[var(--ui-border)] bg-white px-3 py-2 text-sm text-[var(--ui-text)] outline-none focus:border-[var(--ui-primary)]" />
      </label>
      <label className="text-xs font-medium text-[var(--ui-text-secondary)]">{t("Status")}
        <select name="status" defaultValue={status} className="mt-1 block w-44 rounded-md border border-[var(--ui-border)] bg-white px-3 py-2 text-sm text-[var(--ui-text)]">
          {statuses.map((item) => <option key={item} value={item}>{t(item[0].toUpperCase() + item.slice(1))}</option>)}
        </select>
      </label>
      <label className="text-xs font-medium text-[var(--ui-text-secondary)]">{t("Publication")}
        <select name="publication" defaultValue={publication} className="mt-1 block w-36 rounded-md border border-[var(--ui-border)] bg-white px-3 py-2 text-sm text-[var(--ui-text)]">
          {publications.map((item) => <option key={item} value={item}>{t(item[0].toUpperCase() + item.slice(1))}</option>)}
        </select>
      </label>
      <button className="rounded-md border border-[var(--ui-primary)] px-4 py-2 text-sm font-semibold text-[var(--ui-primary)]">{t("Apply")}</button>
    </form>
  </>;
}
