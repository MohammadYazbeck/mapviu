"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { useLocale } from "./locale-provider";

const controls = [
  ["showPrice", "Show price"],
  ["showContact", "Show contact"],
  ["showLocation", "Show exact location"],
] as const;

export function shareSettings(data: FormData) {
  return {
    hours: Number(data.get("hours")),
    showPrice: data.has("showPrice"),
    showContact: data.has("showContact"),
    showLocation: data.has("showLocation"),
  };
}

export function ShareOptions({ listingId, busy, needsPublish = false }: {
  listingId: string; busy: boolean; needsPublish?: boolean;
}) {
  const { t } = useLocale();
  const [visible, setVisible] = useState({ showPrice: true, showContact: true, showLocation: true });
  const query = new URLSearchParams();
  for (const [key] of controls) query.set(key, visible[key] ? "1" : "0");

  return <>
    <label className="block text-sm font-medium">{t("Expires after")}
      <select name="hours" defaultValue="168" disabled={busy} className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-white px-3 text-sm">
        <option value="1">{t("1 hour")}</option><option value="24">{t("1 day")}</option><option value="168">{t("7 days")}</option>
      </select>
    </label>
    <div className="mt-4 divide-y divide-line border-y border-line">
      {controls.map(([key, label]) => <label key={key} className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-sm font-medium">
        <span>{t(label)}</span>
        <input name={key} type="checkbox" checked={visible[key]} disabled={busy}
          onChange={event => setVisible({ ...visible, [key]: event.target.checked })}
          className="size-5 accent-primary" />
      </label>)}
    </div>
    {!visible.showLocation && <p className="mt-2 text-xs text-muted">{t("Only the general area will be shown.")}</p>}
    <div className="mt-5 flex flex-wrap gap-2">
      <a href={`/broker/listings/${listingId}/preview?${query}`} target="_blank" rel="noopener noreferrer"
        className="inline-flex min-h-11 grow items-center justify-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold text-primary hover:bg-primary-subtle">
        {t("Preview")}<ExternalLink size={15} aria-hidden="true" />
      </a>
      <button type="submit" disabled={busy} className="min-h-11 grow rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60">
        {t(busy ? "Please wait..." : needsPublish ? "Publish and create link" : "Create link")}
      </button>
    </div>
  </>;
}
