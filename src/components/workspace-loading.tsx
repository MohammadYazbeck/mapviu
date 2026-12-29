"use client";

import Image from "next/image";
import { useLocale } from "./locale-provider";

export function WorkspaceLoading() {
  const { t } = useLocale();
  return <div role="status" aria-label={t("Loading")} className="min-h-screen bg-[var(--ui-page)] text-[var(--ui-text)]">
    <div className="border-b border-[var(--ui-border)] bg-white px-4 py-3 sm:px-8">
      <div className="mx-auto max-w-6xl"><Image src="/logo.png" width={178} height={55} alt="Mapivu" className="h-8 w-auto" priority /></div>
    </div>
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <div className="animate-pulse space-y-7 motion-reduce:animate-none" aria-hidden="true">
        <div className="space-y-3">
          <div className="h-3 w-28 rounded bg-[var(--ui-border)]" />
          <div className="h-7 w-56 max-w-full rounded bg-[var(--ui-border)]" />
        </div>
        <div className="grid grid-cols-2 gap-5 border-y border-[var(--ui-border)] py-5 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => <div key={index} className="space-y-2">
            <div className="h-3 w-16 rounded bg-[var(--ui-border)]" />
            <div className="h-7 w-12 rounded bg-[var(--ui-border)]" />
          </div>)}
        </div>
        <div className="h-5 w-40 rounded bg-[var(--ui-border)]" />
        {Array.from({ length: 3 }, (_, index) => <div key={index} className="flex gap-4 border-b border-[var(--ui-border)] pb-4">
          <div className="h-20 w-20 shrink-0 rounded bg-[var(--ui-border)]" />
          <div className="flex-1 space-y-3 py-1">
            <div className="h-4 w-2/3 rounded bg-[var(--ui-border)]" />
            <div className="h-3 w-1/2 rounded bg-[var(--ui-border)]" />
            <div className="h-3 w-1/3 rounded bg-[var(--ui-border)]" />
          </div>
        </div>)}
      </div>
    </div>
  </div>;
}
