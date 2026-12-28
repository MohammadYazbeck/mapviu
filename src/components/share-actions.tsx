"use client";

import { useState } from "react";
import { Copy, FileText, MessageCircle } from "lucide-react";
import { useLocale } from "./locale-provider";

const action = "inline-flex min-h-11 flex-auto items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-2 text-sm text-primary hover:border-primary";

export function ShareActions({ path, description, expiresAt }: { path: string; description: string; expiresAt: string }) {
  const { locale } = useLocale();
  const ar = locale === "ar";
  const [text, setText] = useState(description);
  const [message, setMessage] = useState("");
  const [manual, setManual] = useState("");
  const copyLink = ar ? "نسخ الرابط" : "Copy link";
  const copyText = ar ? "نسخ الوصف" : "Copy description";
  const edit = ar ? "تعديل الوصف" : "Edit description";

  async function share(kind: "link" | "description" | "whatsapp") {
    setManual("");
    setMessage("");
    if (Date.parse(expiresAt) <= Date.now()) {
      setMessage(ar ? "انتهت صلاحية الرابط." : "This link has expired.");
      return;
    }
    const url = window.location.origin + path;
    if (kind === "whatsapp") {
      const intro = ar ? "للصور والتفاصيل:" : "Photos and details:";
      const body = [text.trim(), intro + "\n" + url].filter(Boolean).join("\n\n");
      window.open("https://wa.me/?text=" + encodeURIComponent(body), "_blank", "noopener,noreferrer");
      return;
    }
    const value = kind === "link" ? url : text.trim();
    try {
      await navigator.clipboard.writeText(value);
      setMessage(kind === "link" ? ar ? "تم نسخ الرابط." : "Link copied." : ar ? "تم نسخ الوصف." : "Description copied.");
    } catch {
      setManual(value);
      setMessage(ar ? "حدد النص وانسخه يدوياً." : "Select and copy the text manually.");
    }
  }

  return <div className="min-w-0 w-full space-y-2">
    <div className="flex flex-wrap gap-2">
      <button type="button" className={action} onClick={() => share("link")}><Copy size={15} />{copyLink}</button>
      <button type="button" className={action + " disabled:opacity-50"} disabled={!text.trim()} onClick={() => share("description")}>
        <FileText size={15} />{copyText}
      </button>
      <button type="button" className="ui-button flex-auto" onClick={() => share("whatsapp")}>
        <MessageCircle size={17} />{ar ? "واتساب" : "WhatsApp"}
      </button>
    </div>
    {message && <p role="status" className="text-sm text-primary">{message}</p>}
    {manual && <textarea readOnly aria-label={message} dir="auto" rows={3} className="w-full rounded-lg border p-2" onFocus={e => e.currentTarget.select()} value={manual} />}
    <details className="text-sm">
      <summary className="cursor-pointer py-2 text-primary">{edit}</summary>
      <textarea rows={7} aria-label={edit} className="block w-full resize-y rounded-lg border p-3 text-base" value={text}
        onChange={e => { setText(e.target.value); setManual(""); setMessage(""); }} />
    </details>
  </div>;
}
