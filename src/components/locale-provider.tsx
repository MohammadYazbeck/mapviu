"use client";

import { createContext, useContext, useState } from "react";
import { t, type Locale } from "@/lib/locale";

const LocaleContext = createContext<{ locale: Locale; setLocale: (locale: Locale) => void }>({ locale: "ar", setLocale: () => {} });

export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const [current, setCurrent] = useState(locale);
  function updateLocale(next: Locale) {
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
    setCurrent(next);
  }
  return <LocaleContext.Provider value={{ locale: current, setLocale: updateLocale }}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const { locale, setLocale } = useContext(LocaleContext);
  return { locale, setLocale, t: (text: string) => t(locale, text) };
}
