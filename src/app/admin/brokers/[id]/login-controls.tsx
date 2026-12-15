"use client";

import { useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { brokerLoginAction } from "./login-action";

export function LoginControls({ id, phone }: { id: string; phone: string | null }) {
  const { locale } = useLocale();
  const ar = locale === "ar";
  const [message, setMessage] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  return <details className="workspace-section" onToggle={e => { if (!e.currentTarget.open) setUrl(""); }}>
    <summary className="cursor-pointer font-semibold">{ar ? "الدخول واستعادة كلمة المرور" : "Login and password recovery"}</summary>
    <form className="mt-4 grid max-w-lg gap-4 text-sm" onSubmit={async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form, (event.nativeEvent as SubmitEvent).submitter);
      setBusy(true);
      setUrl("");
      setMessage("");
      try {
        const result = await brokerLoginAction(id, data);
        if (!result.ok) throw Error();
        form.reset();
        if (result.token) {
          setUrl(location.origin + "/reset-password#" + result.token);
          setMessage(ar ? "أرسل الرابط للوسيط فقط. صالح لمرة واحدة لمدة 15 دقيقة." : "Send privately to the verified broker. Single use, expires in 15 minutes.");
        } else setMessage(ar ? "تم حفظ الرقم" : "Login phone saved.");
      } catch {
        setMessage(ar ? "تعذّر تنفيذ الطلب. تحقق من الرقم والصلاحيات." : "Could not complete the request. Check the phone number and permissions.");
      } finally { setBusy(false); }
    }}>
      <label>{ar ? "رقم الدخول الخاص" : "Private login phone"}
        <input type="tel" name="phone" dir="ltr" defaultValue={phone ?? ""} placeholder="+963 9XX XXX XXX" className="mt-2 block w-full rounded-md border p-3" />
      </label>
      <label><input type="checkbox" required name="verified" /> {ar ? "تحققت من هوية الوسيط عبر وسيلة موثوقة مسبقاً" : "I verified the broker’s identity through a previously trusted channel."}</label>
      <div className="flex flex-wrap gap-3">
        <button disabled={busy} className="ui-button" name="operation" value="phone">{ar ? "حفظ رقم الدخول" : "Save login phone"}</button>
        <button disabled={busy} className="rounded-md border px-3 py-2" name="operation" value="reset">{ar ? "إنشاء رابط إعادة التعيين" : "Generate reset link"}</button>
      </div>
      {message && <p role="status">{message}</p>}
      {url && <input readOnly aria-label={ar ? "رابط إعادة التعيين" : "Reset link"} dir="ltr" className="min-w-0 rounded-md border p-3" value={url} onFocus={e => e.currentTarget.select()} />}
    </form>
  </details>;
}
