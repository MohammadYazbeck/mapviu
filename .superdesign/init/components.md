# Shared UI Components

This app has no separate primitive component library. Form fields and buttons are styled inline with Tailwind classes. The reusable interactive controls are below.

## LocaleSwitcher
Path: `src/components/locale-switcher.tsx`. Switches between Arabic and English.

```tsx
"use client";

import { useState } from "react";
import { useLocale } from "@/components/locale-provider";

export function LocaleSwitcher() {
  const { locale } = useLocale();
  const [busy, setBusy] = useState(false);
  return <button type="button" disabled={busy} lang={locale === "ar" ? "en" : "ar"}
    aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}
    className="text-sm font-semibold text-[#30776d] hover:underline disabled:opacity-50"
    onClick={async () => {
      setBusy(true);
      const response = await fetch("/api/locale", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: locale === "ar" ? "en" : "ar" }) });
      if (response.ok) window.location.reload();
      else setBusy(false);
    }}>{locale === "ar" ? "English" : "العربية"}</button>;
}
```

## SignOutButton
Path: `src/components/sign-out-button.tsx`. Signs out from the authenticated workspace.

```tsx
"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { useLocale } from "@/components/locale-provider";

export function SignOutButton() {
  const { t } = useLocale();
  const router = useRouter();
  return <button className="whitespace-nowrap text-xs font-medium text-[#30776d] hover:underline sm:text-sm" onClick={async () => {
    await authClient.signOut();
    router.push("/sign-in");
    router.refresh();
  }}>{t("Sign out")}</button>;
}
```
