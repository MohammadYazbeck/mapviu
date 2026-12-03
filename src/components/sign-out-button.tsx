"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { useLocale } from "@/components/locale-provider";

export function SignOutButton() {
  const { t } = useLocale();
  const router = useRouter();
  return <button type="button" aria-label={t("Sign out")} title={t("Sign out")}
    className="inline-flex h-10 items-center justify-center rounded-md px-2 text-xs font-medium text-[var(--ui-text-secondary)] transition-colors hover:bg-[var(--ui-page)] hover:text-[var(--ui-text)] lg:px-3 lg:text-sm"
    onClick={async () => {
    await authClient.signOut();
    router.push("/sign-in");
    router.refresh();
  }}>{t("Sign out")}</button>;
}
