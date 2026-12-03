"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { Locale } from "@/lib/locale";
import { t } from "@/lib/locale";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export function SharedPropertyGallery({ imageIds, grant, title, locale }: {
  imageIds: string[];
  grant: string;
  title: string;
  locale: Locale;
}) {
  const [selected, setSelected] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const suppressClickUntil = useRef(0);
  if (imageIds.length === 0) return null;

  const imageSrc = (index: number) => `/api/share/images/${imageIds[index]}?grant=${grant}`;
  const change = (direction: number) => setSelected((current) => (current + direction + imageIds.length) % imageIds.length);
  const caption = `${t(locale, "Photo")} ${selected + 1} ${t(locale, "of")} ${imageIds.length}`;
  const onTouchStart = (event: React.TouchEvent) => {
    touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  };
  const onTouchEnd = (event: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || imageIds.length < 2) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 45 || Math.abs(dx) <= Math.abs(dy)) return;
    suppressClickUntil.current = Date.now() + 400;
    change((dx < 0 ? 1 : -1) * (locale === "ar" ? -1 : 1));
  };

  return <section aria-label={t(locale, "Photos")} className="shared-gallery -mx-4 mt-6 sm:mx-0 sm:mt-8">
    <div className="relative aspect-[5/4] overflow-hidden bg-[var(--ui-border)] sm:aspect-[16/9]"
      onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <button type="button" onClick={() => {
        if (Date.now() < suppressClickUntil.current) return;
        dialog.current?.showModal();
      }}
        aria-label={t(locale, "Open photo gallery")} className="relative block h-full w-full cursor-zoom-in">
        <Image key={imageIds[selected]} src={imageSrc(selected)} alt={`${title}, ${caption}`} fill priority unoptimized
          sizes="(max-width: 1152px) 100vw, 1152px" className="gallery-photo object-cover" />
      </button>
      <span aria-live="polite" className="absolute bottom-3 end-3 bg-[var(--ui-text)]/90 px-3 py-1.5 text-xs font-medium text-white">
        {caption}
      </span>
    </div>
    {imageIds.length > 1 && <div className="mt-2 flex gap-2 overflow-x-auto px-4 pb-2 sm:px-0" aria-label={t(locale, "Choose a photo")}>
      {imageIds.map((id, index) => <button key={id} type="button" onClick={() => setSelected(index)}
        aria-label={`${t(locale, "Photo")} ${index + 1}`} aria-pressed={selected === index}
        className={`relative h-16 w-20 shrink-0 overflow-hidden border-2 sm:h-20 sm:w-28 ${selected === index ? "border-[var(--ui-accent)]" : "border-transparent hover:border-[var(--ui-primary)]"}`}>
        <Image src={imageSrc(index)} alt="" fill unoptimized sizes="112px" className="object-cover" />
      </button>)}
    </div>}
    <dialog ref={dialog} onKeyDown={(event) => {
      if (imageIds.length < 2) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        change((event.key === "ArrowLeft" ? 1 : -1) * (locale === "ar" ? -1 : 1));
      }
    }}
      className="fixed inset-0 m-auto h-[100dvh] max-h-none w-screen max-w-none bg-[var(--ui-text)] p-4 text-white backdrop:bg-[var(--ui-text)]/90 sm:p-6">
      <div className="mx-auto flex h-full max-w-6xl flex-col">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium">{caption}</p>
          <button type="button" onClick={() => dialog.current?.close()} aria-label={t(locale, "Close")} title={t(locale, "Close")}
            className="flex size-10 items-center justify-center rounded-md border border-white/50 hover:bg-white/10"><X size={20} aria-hidden="true" /></button>
        </div>
        <div className="relative min-h-0 flex-1 py-4" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <Image key={imageIds[selected]} src={imageSrc(selected)} alt={`${title}, ${caption}`} fill unoptimized sizes="100vw" className="gallery-photo object-contain" />
        </div>
        {imageIds.length > 1 && <div className="flex justify-between gap-4">
          <button type="button" onClick={() => change(-1)} aria-label={t(locale, "Previous photo")} title={t(locale, "Previous photo")}
            className="flex size-11 items-center justify-center rounded-md border border-white/50 hover:bg-white/10"><ChevronLeft size={22} className="rtl:rotate-180" aria-hidden="true" /></button>
          <button type="button" onClick={() => change(1)} aria-label={t(locale, "Next photo")} title={t(locale, "Next photo")}
            className="flex size-11 items-center justify-center rounded-md border border-white/50 hover:bg-white/10"><ChevronRight size={22} className="rtl:rotate-180" aria-hidden="true" /></button>
        </div>}
      </div>
    </dialog>
  </section>;
}
