# Shared Layouts

## RootLayout
Path: `src/app/layout.tsx`. Sets language direction and the global font; all routes use it.

```tsx
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { getLocale } from "@/lib/locale-server";
import { LocaleProvider } from "@/components/locale-provider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Mapivu Parcel Map",
  description: "DXF-aligned parcel map viewer",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><LocaleProvider locale={locale}>{children}</LocaleProvider></body>
    </html>
  );
}
```

## BrokerHeader
Path: `src/components/broker-header.tsx`. Shared logo and navigation for broker pages.

```tsx
import Image from "next/image";
import Link from "next/link";
import { SignOutButton } from "@/components/sign-out-button";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";

export async function BrokerHeader() {
  const locale = await getLocale();
  return <header className="border-b border-[#dce7e4] bg-white px-4 py-3 sm:px-8">
    <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <Link href="/"><Image src="/logo.png" width={178} height={55} alt="Mapivu" className="h-8 w-auto sm:h-10" priority /></Link>
      <nav className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs sm:gap-x-5 sm:text-sm">
        <Link href="/broker/listings" className="whitespace-nowrap font-medium text-[#30776d] hover:underline">{t(locale, "Listings")}</Link>
        <Link href="/broker/profile" className="whitespace-nowrap font-medium text-[#30776d] hover:underline">{t(locale, "Profile")}</Link>
        <Link href="/" className="hidden whitespace-nowrap font-medium text-[#30776d] hover:underline sm:inline">{t(locale, "Map")}</Link>
        <LocaleSwitcher />
        <SignOutButton />
      </nav>
    </div>
  </header>;
}
```
