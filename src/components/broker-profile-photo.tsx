"use client";

import Image from "next/image";
import { ChangeEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Trash2, UserRound } from "lucide-react";
import { useLocale } from "@/components/locale-provider";

export function BrokerProfilePhoto({ initialPhotoId, readOnly, endpoint = "/api/broker/profile/photo", framed = true, accountIdentity }: {
  initialPhotoId: string | null; readOnly: boolean; endpoint?: string; framed?: boolean;
  accountIdentity?: { name: string; email: string };
}) {
  const { t } = useLocale();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [photoId, setPhotoId] = useState(initialPhotoId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(""); setMessage("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size < 1 || file.size > 5 * 1024 * 1024) {
      setError(t("Choose a JPEG, PNG, or WebP image up to 5 MB."));
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch(endpoint, { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Photo upload failed.");
      setPhotoId(result.id as string);
      setMessage(t("Profile photo updated"));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Photo upload failed.");
    } finally { setBusy(false); }
  }

  async function remove() {
    if (!window.confirm(t("Remove profile photo?"))) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(endpoint, { method: "DELETE" });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error ?? "Could not remove photo.");
      }
      setPhotoId(null);
      setMessage(t("Profile photo removed"));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove photo.");
    } finally { setBusy(false); }
  }

  return <section className={framed ? "mt-8 border-t border-[var(--ui-border)] pt-6" : ""}
    aria-label={accountIdentity ? t("Profile photo") : undefined} aria-labelledby={accountIdentity ? undefined : "profile-photo-heading"}>
    {!accountIdentity && <h2 id="profile-photo-heading" className="text-base font-semibold">{t("Profile photo")}</h2>}
    <div className={`${accountIdentity ? "" : "mt-4"} flex flex-wrap items-center gap-5`}>
      <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--ui-border)] bg-[var(--ui-primary-subtle)] text-[var(--ui-primary)]">
        {photoId ? <Image src={`${endpoint}?v=${photoId}`} alt={t("Profile photo")}
          width={96} height={96} unoptimized className="h-full w-full object-cover" /> :
          <UserRound size={38} strokeWidth={1.6} aria-hidden="true" />}
      </div>
      {accountIdentity && <div className="min-w-0 flex-1">
        <p className="break-words text-xl font-semibold text-[var(--ui-text)]">{accountIdentity.name}</p>
        <p className="mt-1 break-all text-sm text-[var(--ui-text-secondary)]"><bdi dir="ltr">{accountIdentity.email}</bdi></p>
      </div>}
      {!readOnly && <div className={`flex flex-wrap items-center gap-2 ${accountIdentity ? "w-full" : ""}`}>
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void upload(event)} className="hidden" tabIndex={-1} />
        <button type="button" disabled={busy} onClick={() => inputRef.current?.click()}
          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[var(--ui-primary)] bg-white px-3 text-sm font-semibold text-[var(--ui-primary-hover)] hover:bg-[var(--ui-primary-subtle)] disabled:opacity-50">
          <ImagePlus size={17} aria-hidden="true" />{t(photoId ? "Change photo" : "Upload photo")}
        </button>
        {photoId && <button type="button" disabled={busy} onClick={() => void remove()}
          className="inline-flex min-h-10 items-center gap-2 rounded-md px-3 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
          <Trash2 size={17} aria-hidden="true" />{t("Remove")}
        </button>}
      </div>}
    </div>
    {busy && <p role="status" className="mt-3 text-sm text-[var(--ui-text-secondary)]">{t("Processing photo")}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="mt-3 text-sm text-[var(--ui-primary-hover)]">{message}</p>}
  </section>;
}
