import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Inter } from "next/font/google";
import "./globals.css";
import "./workspace.css";
import { getLocale } from "@/lib/locale-server";
import { LocaleProvider } from "@/components/locale-provider";
import { InstallAppProvider } from "@/components/install-app-provider";

const inter = Inter({
  variable: "--font-english",
  subsets: ["latin"],
  display: "swap",
});

const arabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "MAPIVU | Real estate workspace for brokers",
  description: "Organize property listings, client requests, mapped property locations, and private sharing in one broker workspace.",
  appleWebApp: { capable: true, title: "MAPIVU", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#00665C" };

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
      className={`${inter.variable} ${arabic.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><LocaleProvider locale={locale}><InstallAppProvider>{children}</InstallAppProvider></LocaleProvider></body>
    </html>
  );
}
