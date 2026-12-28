"use client";

import Image from "next/image";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Download, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";

type InstallPromptEvent = Event & {
  prompt: () => Promise<unknown>;
};

type InstallEnvironment = {
  mobile: boolean;
  ios: boolean;
  installed: boolean;
};

const seenKey = "mapivu-install-offer-seen-v1";
const InstallAppContext = createContext<{
  setBrokerEligible: (eligible: boolean) => void;
  openInstall: () => void;
  installed: boolean;
} | null>(null);

function currentEnvironment(): InstallEnvironment {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return {
    mobile: window.matchMedia("(max-width: 767px) and (pointer: coarse)").matches,
    ios,
    installed: window.matchMedia("(display-mode: standalone)").matches
      || Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
  };
}

export function InstallAppProvider({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const [environment, setEnvironment] = useState<InstallEnvironment | null>(null);
  const [brokerEligible, setBrokerEligible] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    if (!environment?.installed) return;
    document.documentElement.dataset.installed = "true";
    return () => { delete document.documentElement.dataset.installed; };
  }, [environment?.installed]);

  const openInstall = useCallback(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  useEffect(() => {
    const updateEnvironment = () => {
      const current = currentEnvironment();
      setEnvironment((previous) => ({ ...current, installed: current.installed || Boolean(previous?.installed) }));
    };
    updateEnvironment();
    window.addEventListener("resize", updateEnvironment);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setEnvironment({ ...currentEnvironment(), installed: true });
      setInstallPrompt(null);
      dialog.current?.close();
      try { window.localStorage.setItem(seenKey, "1"); } catch { /* Storage may be unavailable. */ }
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("resize", updateEnvironment);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!brokerEligible || !environment?.mobile || environment.installed) return;
    try { if (window.localStorage.getItem(seenKey)) return; } catch { /* Storage may be unavailable. */ }
    const timer = window.setTimeout(() => {
      openInstall();
      try { window.localStorage.setItem(seenKey, "1"); } catch { /* Storage may be unavailable. */ }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [brokerEligible, environment, openInstall]);

  async function install() {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      setInstallPrompt(null);
      dialog.current?.close();
    } catch {
      setInstallPrompt(null);
    }
  }

  return <InstallAppContext.Provider value={{ setBrokerEligible, openInstall, installed: environment?.installed ?? false }}>
    {children}
    <dialog ref={dialog} aria-labelledby="install-app-title" className="install-app-dialog" onClick={(event) => {
      if (event.target === dialog.current) dialog.current?.close();
    }}>
      <div className="install-app-dialog-head">
        <Image src="/pwa-icon-192.png" width={48} height={48} alt="" className="install-app-dialog-icon" />
        <div className="min-w-0 flex-1">
          <h2 id="install-app-title" className="text-base font-semibold">{t("Add MAPIVU to Home Screen")}</h2>
          <p className="mt-1 text-sm text-[var(--ui-text-secondary)]">{t("Open MAPIVU directly from your home screen.")}</p>
        </div>
        <button type="button" onClick={() => dialog.current?.close()} aria-label={t("Close")} title={t("Close")}
          className="install-app-close"><X size={18} aria-hidden="true" /></button>
      </div>
      {!installPrompt && <p className="install-app-instructions">{environment?.ios
        ? t("Tap Share, then Add to Home Screen in your browser.")
        : t("Open your browser menu and choose Install app or Add to Home screen.")}</p>}
      <div className="install-app-actions">
        <button type="button" onClick={() => dialog.current?.close()} className="install-app-later">{t(installPrompt ? "Not now" : "Done")}</button>
        {installPrompt && <button type="button" onClick={install} className="ui-button"><Download size={17} aria-hidden="true" />{t("Install app")}</button>}
      </div>
    </dialog>
  </InstallAppContext.Provider>;
}

function useInstallApp() {
  const context = useContext(InstallAppContext);
  if (!context) throw new Error("InstallAppProvider is missing.");
  return context;
}

export function BrokerInstallOffer() {
  const { setBrokerEligible } = useInstallApp();
  useEffect(() => {
    setBrokerEligible(true);
    return () => setBrokerEligible(false);
  }, [setBrokerEligible]);
  return null;
}

export function InstallAppSettings() {
  const { t } = useLocale();
  const { openInstall, installed } = useInstallApp();
  if (installed) return null;
  return <button type="button" onClick={openInstall} className="install-app-settings-button">
    <span>{t("Add MAPIVU to Home Screen")}</span>
    <Download size={18} aria-hidden="true" />
  </button>;
}
