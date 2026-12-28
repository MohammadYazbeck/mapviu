"use client";

import { useRef, useState } from "react";
import { Settings, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { DEFAULT_BASE_MAP } from "./base-map";
import type { BaseMap } from "./types";

type SettingsValue = {
  baseMap: BaseMap;
  boundaries: boolean;
  numbers: boolean;
  pins: boolean;
};

const defaults: SettingsValue = { baseMap: DEFAULT_BASE_MAP, boundaries: true, numbers: true, pins: true };

export function useMapSettings(userId: string) {
  const key = `mapivu.map.settings.v1:${userId}`;
  const [settings, setSettings] = useState<SettingsValue>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      return {
        baseMap: saved?.baseMap === "street" ? "street" : DEFAULT_BASE_MAP,
        boundaries: saved?.boundaries !== false,
        numbers: saved?.numbers !== false,
        pins: saved?.pins !== false,
      };
    } catch {
      return defaults;
    }
  });
  function update(change: Partial<SettingsValue>) {
    const next = { ...settings, ...change };
    setSettings(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage can be disabled; keep the controls usable for this visit.
    }
  }
  return { settings, update };
}

export function MapSettings({ settings, update, broker, selected }: ReturnType<typeof useMapSettings> & {
  broker: boolean;
  selected: boolean;
}) {
  const { t, locale } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const layers = [
    { key: "boundaries", label: "Property boundaries" },
    { key: "numbers", label: "Property numbers" },
    { key: "pins", label: "My listing pins" },
  ] as const;

  return <>
    <button type="button" aria-label={t("Map settings")} title={t("Map settings")} aria-haspopup="dialog"
      className={`absolute left-3 z-[1000] grid size-11 place-items-center rounded-lg border border-[var(--ui-border)] bg-white text-[var(--ui-primary)] shadow-md hover:bg-[var(--ui-primary-subtle)] md:bottom-4 md:left-5 ${selected ? "max-md:top-16" : "bottom-3"}`}
      onClick={() => dialog.current?.showModal()}>
      <Settings size={21} aria-hidden="true" />
    </button>
    <dialog ref={dialog} aria-labelledby="map-settings-title" dir={locale === "ar" ? "rtl" : "ltr"}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[90dvh] w-full max-w-none overflow-auto rounded-t-2xl bg-white text-[var(--ui-text)] shadow-xl backdrop:bg-black/30 md:bottom-[68px] md:left-5 md:right-auto md:max-h-[calc(100dvh-80px)] md:w-80 md:rounded-xl md:backdrop:bg-transparent"
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-2">
        <div className="flex items-center justify-between">
          <h2 id="map-settings-title" className="text-base font-semibold">{t("Map settings")}</h2>
          <button type="button" className="grid size-11 place-items-center rounded-lg hover:bg-[var(--ui-page)]"
            title={t("Close")} aria-label={t("Close")} onClick={() => dialog.current?.close()}>
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        <div role="group" aria-label={t("Map type")} className="mb-2 mt-1 flex rounded-lg bg-[var(--ui-page)] p-1">
          {(["google", "street"] as const).map(baseMap =>
            <button type="button" key={baseMap} aria-pressed={settings.baseMap === baseMap}
              onClick={() => update({ baseMap })}
              className="min-h-11 flex-1 rounded-md px-1 text-sm font-medium aria-pressed:bg-[var(--ui-primary)] aria-pressed:text-white">
              {t(baseMap === "google" ? "Google Satellite" : "Street map")}
            </button>
          )}
        </div>
        <div className="divide-y divide-[var(--ui-border)]">
          {layers.map(({ key, label }) => {
            if (key === "pins" && !broker) return null;
            const disabled = key === "numbers" && !settings.boundaries;
            const checked = !disabled && settings[key];
            return <button type="button" key={key} role="switch" aria-checked={checked} disabled={disabled}
              onClick={() => update({ [key]: !settings[key] })}
              className="flex min-h-12 w-full items-center justify-between gap-3 text-start text-sm font-medium disabled:opacity-50">
              {t(label)}
              <span aria-hidden="true" className={`flex h-6 w-11 shrink-0 rounded-full p-0.5 ${checked ? "justify-end bg-[var(--ui-primary)]" : "bg-[var(--ui-text-muted)]"}`}>
                <span className="size-5 rounded-full bg-white" />
              </span>
            </button>;
          })}
        </div>
      </div>
    </dialog>
  </>;
}
