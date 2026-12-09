"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useLocale } from "@/components/locale-provider";

export function SignOutButton({ showLabel = false }: { showLabel?: boolean }) {
  const { t } = useLocale();
  const router = useRouter();
  return <button type="button" aria-label={t("Sign out")} title={t("Sign out")}
    className={`inline-flex h-10 items-center justify-center gap-2 rounded-md text-[var(--ui-text-secondary)] transition-colors hover:bg-[var(--ui-page)] hover:text-[var(--ui-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-primary)] ${showLabel ? "min-w-11 px-3 text-sm font-medium" : "w-10"}`}
    onClick={async () => {
    await authClient.signOut();
    router.push("/sign-in");
    router.refresh();
  }}><LogOut size={19} strokeWidth={1.8} aria-hidden="true" />{showLabel && t("Sign out")}</button>;
}
