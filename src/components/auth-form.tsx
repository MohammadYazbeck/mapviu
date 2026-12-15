"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { useLocale } from "@/components/locale-provider";
import { loginPhone } from "@/lib/login-phone";

export function AuthForm({ initialMode = "sign-in", support }: { initialMode?: "sign-in" | "register"; support?: string }) {
  const { t, locale } = useLocale();
  const ar = locale === "ar";
  const router = useRouter();
  const [mode, setMode] = useState<"sign-in" | "register">(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    try {
      if (mode === "sign-in") {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) {
          setError(ar ? "تحقق من رقم الهاتف أو البريد الإلكتروني وكلمة المرور." : "Check your phone or email and password.");
          return;
        }
      } else {
        const phone = loginPhone(data.get("phone"));
        const office = String(data.get("office")).trim();
        if (!phone || office.length < 2) {
          setError(ar ? "أدخل رقم جوال سوري واسم مكتب صحيحين." : "Enter a Syrian mobile number and a valid office name.");
          return;
        }
        const result = await authClient.$fetch("/sign-up/email", { method: "POST", body: {
          name: String(data.get("name")).trim(), phone, password,
          email: email || crypto.randomUUID() + "@phone.invalid",
        } });
        if (result.error) {
          setError(ar ? "تعذّر التسجيل. تحقق من الرقم والبريد أو سجّل الدخول." : "Registration failed. Check your number and email or sign in.");
          return;
        }
        const request = await fetch("/api/broker/organization", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: office }) });
        if (!request.ok) {
          // The broker workspace can retry the office request without creating another login.
          router.replace("/broker");
          return;
        }
      }
      router.push("/broker");
      router.refresh();
    } catch { setError(t("Authentication failed.")); }
    finally { setBusy(false); }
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
        {mode === "register" && <>
          <label className="block text-sm font-medium">{ar ? "اسم المكتب" : "Office name"}
            <input required name="office" autoComplete="organization" minLength={2} maxLength={120} className="mt-2 w-full rounded-md border p-3" />
          </label>
          <label className="block text-sm font-medium">{ar ? "رقم الجوال لتسجيل الدخول" : "Login mobile number"}
            <input required type="tel" dir="ltr" name="phone" autoComplete="tel" placeholder="+963 9XX XXX XXX" className="mt-2 w-full rounded-md border p-3" />
          </label>
        </>}
        <label key={mode} className="block text-sm font-medium">{mode === "register" ? t("Email (optional)") : ar ? "رقم الهاتف أو البريد الإلكتروني" : "Phone or Email"}
          <input required={mode === "sign-in"} name="email" dir="ltr" type={mode === "register" ? "email" : "text"} autoComplete={mode === "register" ? "email" : "username"} className="mt-2 w-full rounded-md border border-[var(--ui-border)] px-3 py-2.5 outline-none focus:border-[var(--ui-primary)]" />
        </label>
        <label className="block text-sm font-medium">{t("Password")}
          <input required name="password" type="password" minLength={8} autoComplete={mode === "register" ? "new-password" : "current-password"} className="mt-2 w-full rounded-md border border-[var(--ui-border)] px-3 py-2.5 outline-none focus:border-[var(--ui-primary)]" />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="min-h-11 w-full rounded-md bg-[var(--ui-primary)] px-4 py-2.5 font-semibold text-white hover:bg-[var(--ui-primary-hover)] disabled:opacity-60">
          {busy ? t("Please wait...") : mode === "sign-in" ? t("Sign in") : t("Create account")}
        </button>
      </form>
      {mode === "sign-in" && <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-medium text-[var(--ui-primary)]">{ar ? "نسيت كلمة المرور؟" : "Forgot password?"}</summary>
        <p className="mt-2">{ar ? "تواصل مع إدارة MAPIVU للتحقق من هويتك والحصول على رابط إعادة تعيين كلمة المرور. لا تشارك كلمة مرورك." : "Contact the MAPIVU administrator to verify your identity and receive a reset link. Never share your password."}</p>
        {support && <a className="mt-3 inline-block font-semibold text-[var(--ui-primary)]" href={`https://wa.me/${support}?text=${encodeURIComponent(ar ? "أحتاج إلى إعادة تعيين كلمة مرور MAPIVU" : "I need help resetting my MAPIVU password.")}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
      </details>}
    </>
  );
}
