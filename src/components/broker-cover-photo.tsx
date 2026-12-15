"use client";

import Image from "next/image";
import { ChangeEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Trash2 } from "lucide-react";
import { useLocale } from "@/components/locale-provider";

const endpoint = "/api/broker/profile/cover";

export function BrokerCoverPhoto({ initialCoverId, readOnly }: { initialCoverId: string | null; readOnly: boolean }) {
  const { t } = useLocale();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [coverId, setCoverId] = useState(initialCoverId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(""); setMessage("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size < 1 || file.size > 8 * 1024 * 1024) {
      setError(t("Choose a JPEG, PNG, or WebP cover image up to 8 MB."));
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch(endpoint, { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? t("Cover upload failed."));
      setCoverId(result.id as string);
      setMessage(t("Cover photo updated"));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Cover upload failed."));
    } finally { setBusy(false); }
  }

  async function remove() {
    if (!window.confirm(t("Remove cover photo?"))) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(endpoint, { method: "DELETE" });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error ?? t("Could not remove cover photo."));
      }
      setCoverId(null);
      setMessage(t("Cover photo removed"));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Could not remove cover photo."));
    } finally { setBusy(false); }
  }

  return <section className="mt-6" aria-label={t("Cover photo")}>
    <div className="relative h-40 overflow-hidden rounded-md border border-[var(--ui-border)] bg-[var(--ui-primary-subtle)] sm:h-52">
      {coverId ? <Image src={`${endpoint}?v=${coverId}`} alt={t("Cover photo")}
        fill unoptimized sizes="(max-width: 640px) 100vw, 1440px" className="object-cover" /> :
        <div className="flex h-full items-center justify-center text-sm text-[var(--ui-text-secondary)]">{t("No cover photo")}</div>}
    </div>
    {!readOnly && <div className="mt-3 flex flex-wrap items-center gap-2">
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void upload(event)} className="hidden" tabIndex={-1} />
      <button type="button" disabled={busy} onClick={() => inputRef.current?.click()}
        className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[var(--ui-border)] bg-white px-3 text-sm font-medium text-[var(--ui-primary-hover)] hover:border-[var(--ui-primary)] disabled:opacity-50">
        <ImagePlus size={17} aria-hidden="true" />{t(coverId ? "Change cover" : "Upload cover")}
      </button>
      {coverId && <button type="button" disabled={busy} onClick={() => void remove()}
        className="inline-flex min-h-10 items-center gap-2 rounded-md px-3 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
        <Trash2 size={17} aria-hidden="true" />{t("Remove")}
      </button>}
    </div>}
    {busy && <p role="status" className="mt-2 text-sm text-[var(--ui-text-secondary)]">{t("Processing photo")}</p>}
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="mt-2 text-sm text-[var(--ui-primary-hover)]">{message}</p>}
  </section>;
}
