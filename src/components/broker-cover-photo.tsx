"use client";

import Image from "next/image";
import { ChangeEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Trash2 } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { BrokerProfilePhoto } from "./broker-profile-photo";

const endpoint = "/api/broker/profile/cover";

export function BrokerCoverPhoto({ initialCoverId, initialPhotoId, identity, readOnly }: {
  initialCoverId: string | null; initialPhotoId: string | null;
  identity: { name: string; email: string }; readOnly: boolean;
}) {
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

  return <section className="account-identity" aria-label={t("Account")}>
    {coverId && <div className="relative h-32 sm:h-44">
      <Image src={`${endpoint}?v=${coverId}`} alt={t("Cover photo")} fill unoptimized className="rounded-t-xl object-cover" />
      {!readOnly && <button type="button" disabled={busy} onClick={() => void remove()}
        aria-label={t("Remove cover photo?")} title={t("Remove cover photo?")}
        className="absolute end-3 top-3 grid size-10 place-items-center rounded-full bg-white text-red-700">
        <Trash2 size={17} aria-hidden="true" />
      </button>}
    </div>}
    <div className="account-media">
      <BrokerProfilePhoto initialPhotoId={initialPhotoId} readOnly={readOnly} framed={false} accountIdentity={identity}
        coverAction={<>
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} hidden />
          <button type="button" disabled={busy} onClick={() => inputRef.current?.click()}>
            <ImagePlus size={17} aria-hidden="true" />{t(coverId ? "Change cover" : "Upload cover")}
          </button>
        </>} />
      {busy && <p role="status">{t("Processing photo")}</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {message && <p role="status">{message}</p>}
    </div>
  </section>;
}
