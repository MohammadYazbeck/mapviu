"use client";

import Image from "next/image";
import { ChangeEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { ListingImage } from "@/lib/image-service";
import { useLocale } from "@/components/locale-provider";

export function PhotoManager({ listingId, initial, readOnly = false }: { listingId: string; initial: ListingImage[]; readOnly?: boolean }) {
  const { locale, t } = useLocale();
  const router = useRouter();
  const [images, setImages] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState<{ index: number; total: number; percent: number } | null>(null);

  function uploadOne(file: File, index: number, total: number): Promise<ListingImage> {
    return new Promise((resolve, reject) => {
      const form = new FormData();
      form.set("file", file);
      const request = new XMLHttpRequest();
      request.open("POST", `/api/broker/listings/${listingId}/images`);
      request.responseType = "json";
      request.upload.onprogress = (event) => {
        if (event.lengthComputable) setProgress({ index, total, percent: Math.round(event.loaded / event.total * 100) });
      };
      request.onload = () => {
        if (request.status >= 200 && request.status < 300) resolve(request.response as ListingImage);
        else reject(new Error(request.response?.error ?? "Upload failed."));
      };
      request.onerror = () => reject(new Error("Upload failed."));
      request.send(form);
    });
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    setBusy(true);
    setError("");
    setMessage("");
    let uploaded = false;
    try {
      for (const [index, file] of files.entries()) {
        setProgress({ index: index + 1, total: files.length, percent: 0 });
        const result = await uploadOne(file, index + 1, files.length);
        setImages((current) => [...current, result]);
        uploaded = true;
      }
      setMessage(t("Photos added"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload failed.");
    } finally {
      setProgress(null);
      setBusy(false);
      if (uploaded) router.refresh();
    }
  }

  async function remove(imageId: string) {
    if (!window.confirm(locale === "ar" ? "إزالة هذه الصورة؟" : "Remove this photo?")) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/broker/listings/${listingId}/images/${imageId}`, { method: "DELETE" });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error ?? "Could not remove photo.");
      }
      setImages((current) => current.filter((image) => image.id !== imageId));
      setMessage(t("Photo removed"));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove photo.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="mt-10 max-w-3xl border-t border-[var(--ui-border)] pt-6" aria-labelledby="photos-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="photos-heading" className="text-base font-semibold">{t("Photos")} <span className="font-normal text-[var(--ui-text-secondary)]">({images.length}/10)</span></h2>
      {!readOnly && <label className={`inline-flex cursor-pointer rounded-md border border-[var(--ui-primary)] px-3 py-2 text-sm font-semibold text-[var(--ui-primary)] ${busy || images.length >= 10 ? "pointer-events-none opacity-50" : ""}`}>
        {t("Add photos")}
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy || images.length >= 10}
          onChange={(event) => void upload(event)} className="sr-only" />
      </label>}
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {progress && <div className="mt-3" role="status">
      <p className="text-sm text-[var(--ui-text-secondary)]">{progress.percent === 100 ? t("Processing photo") : t("Uploading photo")} {progress.index} {t("of")} {progress.total}</p>
      <progress value={progress.percent} max={100} aria-label={t("Photo upload")} className="mt-2 h-2 w-full accent-[var(--ui-primary)]" />
    </div>}
    {message && <p role="status" className="mt-3 text-sm font-medium text-[var(--ui-primary-hover)]">{message}</p>}
    {images.length === 0 ? <p className="mt-4 text-sm text-[var(--ui-text-secondary)]">{t("No photos yet.")}</p> :
      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {images.map((image, index) => <li key={image.id} className="min-w-0">
          <div className="relative aspect-[4/3] overflow-hidden rounded-md border border-[var(--ui-border)] bg-white">
            <Image src={`/api/broker/listings/${listingId}/images/${image.id}`} alt={`Listing photo ${index + 1}`}
              fill unoptimized sizes="(max-width: 640px) 50vw, 240px" className="object-cover" />
          </div>
          {!readOnly && <button type="button" disabled={busy} onClick={() => void remove(image.id)}
            className="mt-2 text-sm font-medium text-red-700 hover:underline disabled:opacity-50">{t("Remove")}</button>}
        </li>)}
      </ul>}
  </section>;
}
