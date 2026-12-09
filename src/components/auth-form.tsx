"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { useLocale } from "@/components/locale-provider";

export function AuthForm({ initialMode = "sign-in" }: { initialMode?: "sign-in" | "register" }) {
  const { t } = useLocale();
  const router = useRouter();
  const [mode, setMode] = useState<"sign-in" | "register">(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "");
    const password = String(data.get("password") ?? "");
    const result = mode === "sign-in"
      ? await authClient.signIn.email({ email, password })
      : await authClient.signUp.email({ email, password, name: String(data.get("name") ?? "") });
    setBusy(false);
    if (result.error) {
      setError(result.error.message ?? t("Authentication failed."));
      return;
    }
    router.push("/broker");
    router.refresh();
  }

  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-1 rounded-md bg-[var(--ui-primary-subtle)] p-1" role="group" aria-label={t("Access mode")}>
        {(["sign-in", "register"] as const).map((item) => (
          <button key={item} type="button" aria-pressed={mode === item}
            className={`min-h-10 rounded px-3 text-sm font-semibold transition-colors ${mode === item ? "bg-white text-[var(--ui-primary-hover)] shadow-sm" : "text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]"}`}
            onClick={() => { setMode(item); setError(""); }}>
            {item === "sign-in" ? t("Sign in") : t("Create account")}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="workspace-form mt-6 space-y-5">
        {mode === "register" && <label className="block text-sm font-medium">{t("Full name")}
          <input required name="name" autoComplete="name" maxLength={120} className="mt-2 w-full rounded-md border border-[var(--ui-border)] px-3 py-2.5 outline-none focus:border-[var(--ui-primary)]" />
        </label>}
        <label className="block text-sm font-medium">{t("Email")}
          <input required name="email" type="email" autoComplete="email" className="mt-2 w-full rounded-md border border-[var(--ui-border)] px-3 py-2.5 outline-none focus:border-[var(--ui-primary)]" />
        </label>
        <label className="block text-sm font-medium">{t("Password")}
          <input required name="password" type="password" minLength={8} autoComplete={mode === "register" ? "new-password" : "current-password"} className="mt-2 w-full rounded-md border border-[var(--ui-border)] px-3 py-2.5 outline-none focus:border-[var(--ui-primary)]" />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="min-h-11 w-full rounded-md bg-[var(--ui-primary)] px-4 py-2.5 font-semibold text-white hover:bg-[var(--ui-primary-hover)] disabled:opacity-60">
          {busy ? t("Please wait...") : mode === "sign-in" ? t("Sign in") : t("Create account")}
        </button>
      </form>
    </>
  );
}
