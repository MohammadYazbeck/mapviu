"use client";

import { ListingModified } from "@/components/listing-modified";
import { classification, landUses, ownerNumber } from "@/lib/listing-filters";

import { ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { Listing, ListingStatus, OfferType, PropertyType } from "@/lib/listing-service";
import type { BrokerProfile } from "@/lib/broker-profile";
import { extraFields } from "@/lib/listing-extras";
import { areaInputValue, toDonums, toSquareMeters } from "@/lib/area";
import { useLocale } from "@/components/locale-provider";
import { PublicationBadge } from "@/components/publication-badge";
import type { PropertyPin } from "@/components/property-pin-map";
import type { ParcelCandidate, listingSite } from "@/lib/parcel-catalog";
import { lookupParcelLocality } from "@/lib/parcel-locality";
import { uploadListingDocument } from "@/components/document-manager";
import { ListingChoices, ListingPreview, ListingSection, listingTypeSummary, PriceInput, RoomCounter, StepNavigation } from "./listing-steps";
import "./listing-flow.css";
import { ArrowLeft, ArrowRight, ImagePlus, FileText, Image as ImageIcon, Plus, Trash2 } from "lucide-react";

const PropertyPinMap = dynamic(() => import("@/components/property-pin-map"), { ssr: false,
  loading: () => <div className="aspect-[4/3] w-full rounded-md bg-[var(--ui-border)] sm:aspect-[16/9]" /> });

const inputClass = "mt-1.5 w-full rounded-md border border-[var(--ui-border)] bg-white px-3 py-2.5 text-sm text-[var(--ui-text)] outline-none focus:border-[var(--ui-primary)]";
type PendingPhoto = { id: string; file: File; previewUrl: string; uploadId?: string };

export function ListingForm({ initial, contactDefaults, site, children }: {
  children?: ReactNode;
  initial?: Listing;
  contactDefaults?: BrokerProfile;
  site?: NonNullable<ReturnType<typeof listingSite>> & { locality: string };
}) {
  const { locale, t } = useLocale();
  const router = useRouter();
  const [listing, setListing] = useState(initial);
  const [landChoice, setLandChoice] = useState(initial?.landUse ? classification(initial.landUse) : "");
  const [landText, setLandText] = useState(initial?.landUse ?? "");
  const duplicateDialog = useRef<HTMLDialogElement>(null);
  const [duplicate, setDuplicate] = useState<{ id: string; title: string }>();
  const accepted = useRef("");
  const [offerType, setOfferType] = useState<OfferType>(initial?.offerType ?? "sale");
  const [propertyType, setPropertyType] = useState<PropertyType>(initial?.propertyType ?? (site ? "land" : "apartment"));
  const initialArea = initial?.areaSquareMeters ?? site?.areaSqm;
  const [areaSquareMeters, setAreaSquareMeters] = useState(initialArea?.toString() ?? "");
  const [areaDonums, setAreaDonums] = useState(initialArea ? areaInputValue(toDonums(initialArea)) : "");
  const cityRef = useRef<HTMLInputElement>(null);
  const [pin, setPin] = useState<PropertyPin | null>(initial?.latitude != null && initial?.longitude != null
    ? { latitude: initial.latitude, longitude: initial.longitude } : site?.pin ?? null);
  const [parcels, setParcels] = useState<ParcelCandidate[]>([]);
  const [parcelKey, setParcelKey] = useState<string | null>(initial?.parcelKey ?? site?.key ?? null);
  const [parcelLoading, setParcelLoading] = useState(Boolean(pin));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [documentName, setDocumentName] = useState("");
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [pendingDocuments, setPendingDocuments] = useState<{ name: string; file: File; uploadId?: string }[]>([]);
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const photoUrls = useRef(new Set<string>());

  useEffect(() => {
    const urls = photoUrls.current;
    return () => { for (const url of urls) URL.revokeObjectURL(url); };
  }, []);

  const leaving = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [revision, setRevision] = useState(0);
  const [attempted, setAttempted] = useState(0);
  const [saved, setSaved] = useState(0);
  const isDraft = listing?.publicationState !== "published";
  const ar = locale === "ar";
  const dirty = revision !== saved;
  const changed = () => { setMessage(""); setRevision(value => value + 1); };

  const [step, setStep] = useState(0);
  const [expanded, setExpanded] = useState<number[]>([]);
  const editing = !!initial;
  const visible = (index: number) => editing ? expanded.includes(index) : step === index;
  function toggle(index: number) {
    setExpanded(open => open.includes(index) ? open.filter(i => i !== index) : [...open, index]);
  }
  const [review, setReview] = useState<FormData | null>(null);
  const labels = ar ? ["الأساسيات", "السعر والمساحة", "الموقع", "التفاصيل والصور", "المراجعة"]
    : ["Basics", "Pricing & area", "Location", "Details & media", "Review"];
  const heading = useRef<HTMLHeadingElement>(null);
  const summaries = listing && editing ? [
    listingTypeSummary(propertyType, offerType, t),
    [listing.salePrice != null && `${listing.salePrice.toLocaleString("en-US")} ${listing.saleCurrency}`,
      listing.rentPrice != null && `${listing.rentPrice.toLocaleString("en-US")} ${listing.rentCurrency}`,
      listing.areaSquareMeters && `${listing.areaSquareMeters} m²`].filter(Boolean).join(" · "),
    listing.locationText, listing.description, [listing.contactName, listing.contactPhone].filter(Boolean).join(" · "),
  ] : [];
  function section(index: number) {
    return { index, editing, visible: visible(index), toggle,
      title: editing && index === 4 ? (ar ? "المالك والتواصل" : "Owner & contact") : labels[index],
      summary: dirty ? undefined : summaries[index] };
  }

  function go(next: number, field?: HTMLElement | null) {
    if (editing) setExpanded(open => open.includes(next) ? open : [...open, next]);
    else {
      if (next === 4 && formRef.current) setReview(new FormData(formRef.current));
      setStep(next);
    }
    requestAnimationFrame(() => {
      if (field) {
        const disclosure = field.closest("details");
        if (disclosure) disclosure.open = true;
        field.scrollIntoView({ block: "center" });
        field.focus({ preventScroll: true });
        if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) field.reportValidity();
      } else {
        heading.current?.focus({ preventScroll: true });
        formRef.current?.scrollIntoView({ block: "start" });
      }
    });
  }

  function queuePhotos(files: FileList | null) {
    const selected = Array.from(files ?? []);
    if (selected.length === 0) return;
    if (selected.length + pendingPhotos.length > 10) {
      setError(locale === "ar" ? "يمكن إضافة 10 صور للعقار كحد أقصى." : "A listing can have at most 10 photos.");
      return;
    }
    if (selected.some((file) => file.size < 1 || file.size > 5 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
      setError(t("Choose a JPEG, PNG, or WebP image up to 5 MB."));
      return;
    }
    const queued = selected.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      photoUrls.current.add(previewUrl);
      return { id: crypto.randomUUID(), file, previewUrl };
    });
    setPendingPhotos((current) => [...current, ...queued]);
    changed();
    setError("");
  }

  function queueDocument() {
    const name = documentName.trim();
    if (!documentFile || name.length < 2 || name.length > 120 || pendingDocuments.length >= 5) return;
    if (documentFile.size < 1 || documentFile.size > 10 * 1024 * 1024 ||
      !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(documentFile.type)) {
      setError(locale === "ar" ? "اختر ملف PDF أو صورة بحجم لا يتجاوز 10 ميغابايت." : "Choose a PDF or image up to 10 MB.");
      return;
    }
    setPendingDocuments((current) => [...current, { name, file: documentFile }]);
    changed();
    setDocumentName(""); setDocumentFile(null); setError("");
    const input = document.getElementById("pending-document-file") as HTMLInputElement | null;
    if (input) input.value = "";
  }

  useEffect(() => {
    if (!site || site.locality || pin !== site.pin) return;
    const controller = new AbortController();
    void lookupParcelLocality(pin.latitude, pin.longitude, locale, controller.signal).then(name => {
      if (name && !controller.signal.aborted && cityRef.current && !cityRef.current.value) {
        cityRef.current.value = name.slice(0, 100);
        setRevision(value => value + 1);
      }
    }).catch(() => { /* The broker can enter the locality manually. */ });
    return () => controller.abort();
  }, [site, pin, locale]);

  useEffect(() => {
    if (!pin) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/broker/parcels?lat=${pin.latitude}&lng=${pin.longitude}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Parcel lookup unavailable.");
        const result = await response.json() as { parcels: ParcelCandidate[] };
        if (!controller.signal.aborted) setParcels(result.parcels);
      } catch {
        if (!controller.signal.aborted) setParcels([]);
      } finally {
        if (!controller.signal.aborted) setParcelLoading(false);
      }
    })();
    return () => controller.abort();
  }, [pin]);

  function movePin(next: PropertyPin) {
    changed();
    setPin(next);
    if (!site) setParcelKey(null);
    setParcels([]);
    setParcelLoading(true);
  }

  function clearPin() {
    changed();
    setPin(null);
    setParcelKey(null);
    setParcels([]);
    setParcelLoading(false);
  }

  function updateArea(value: string, unit: "squareMeters" | "donums") {
    const amount = Number(value);
    const converted = value !== "" && Number.isFinite(amount)
      ? areaInputValue(unit === "squareMeters" ? toDonums(amount) : toSquareMeters(amount)) : "";
    if (unit === "squareMeters") {
      setAreaSquareMeters(value);
      setAreaDonums(converted);
    } else {
      setAreaDonums(value);
      setAreaSquareMeters(converted);
    }
  }

  async function removeFile(kind: "images" | "documents", id?: string) {
    if (!id || !listing) return true;
    if (!window.confirm(ar ? "حذف الملف؟" : "Remove this file?")) return false;
    setBusy(true);
    try {
      const response = await fetch(`/api/broker/listings/${listing.id}/${kind}/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      return true;
    } catch {
      setError(ar ? "تعذر حذف الملف." : "Could not remove file.");
      return false;
    } finally { setBusy(false); }
  }

  async function save(form: HTMLFormElement, action: "auto" | "draft" | "publish" | "update") {
    if (busy) return;
    const data = new FormData(form);
    if (!String(data.get("title") ?? "").trim()) {
      setError(ar ? "أدخل اسم العقار." : "Enter a property name.");
      go(0, form.querySelector<HTMLInputElement>('[name="title"]'));
      return;
    }
    if (action === "publish" && !window.confirm(ar ? "نشر هذا العقار للمشاركة؟" : "Publish this listing for sharing?")) return;
    setAttempted(revision);
    setBusy(true);
    setError("");
    setMessage("");
    const number = (name: string) => {
      const value = String(data.get(name) ?? "").trim();
      return value === "" ? null : Number(value);
    };
    const body = {
      saveAsDraft: action === "auto" || action === "draft",
      title: String(data.get("title") ?? ""),
      description: String(data.get("description") ?? ""),
      offerType, propertyType,
      salePrice: offerType === "rent" ? null : number("salePrice"),
      saleCurrency: offerType === "rent" ? null : String(data.get("saleCurrency") ?? ""),
      rentPrice: offerType === "rent" || offerType === "both" ? number("rentPrice") : null,
      rentCurrency: offerType === "rent" || offerType === "both" ? String(data.get("rentCurrency") ?? "") : null,
      rentTermMonths: offerType === "rent" || offerType === "both" ? number("rentTermMonths") : null,
      areaSquareMeters: number("areaSquareMeters"),
      governorate: String(data.get("governorate") ?? ""),
      city: String(data.get("city") ?? ""),
      neighborhood: String(data.get("neighborhood") ?? ""),
      street: String(data.get("street") ?? ""),
      landUse: propertyType !== "land" ? "" : landChoice === "Other" ? landText :
        initial?.landUse && classification(initial.landUse) === landChoice ? initial.landUse : landChoice,
      bedrooms: number("bedrooms"), bathrooms: number("bathrooms"),
      floor: number("floor"), floorCount: number("floorCount"),
      contactName: String(data.get("contactName") ?? ""),
      contactPhone: String(data.get("contactPhone") ?? ""),
      contactWhatsapp: String(data.get("contactWhatsapp") ?? ""),
      contactEmail: String(data.get("contactEmail") ?? ""),
      ownerName: String(data.get("ownerName") ?? ""),
      ownerPhone: String(data.get("ownerPhone") ?? ""),
      extras: Object.fromEntries(extraFields[propertyType].map((field) => {
        const key = `extra:${field.key}`;
        if (field.kind === "boolean") return [field.key, data.has(key)];
        if (field.kind === "number") return [field.key, number(key)];
        return [field.key, String(data.get(key) ?? "")];
      })),
      latitude: pin?.latitude ?? null,
      longitude: pin?.longitude ?? null,
      parcelKey: pin ? parcelKey : null,
      ...(listing ? { expectedVersion: listing.version } : {}),
    };
    try {
      const phone = ownerNumber(body.ownerPhone);
      const pair = phone + ":" + body.parcelKey;
      if (body.parcelKey && phone && pair !== accepted.current &&
        (body.parcelKey !== listing?.parcelKey || phone !== ownerNumber(listing?.ownerPhone ?? ""))) {
        const check = await fetch("/api/broker/listings/duplicate", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: body.ownerPhone, key: body.parcelKey, except: listing?.id ?? "" }),
        });
        if (!check.ok) throw new Error(ar ? "تعذر التحقق من التكرار. حاول مجدداً." : "Could not check for duplicates. Please retry.");
        const match = await check.json();
        if (match) {
          setDuplicate(match);
          const dialog = duplicateDialog.current!;
          dialog.returnValue = "";
          const proceed = await new Promise<boolean>(resolve => {
            dialog.addEventListener("close", () => resolve(dialog.returnValue === "continue"), { once: true });
            dialog.showModal();
          });
          if (!proceed) return;
          accepted.current = pair;
        }
      }
      const response = await fetch(listing ? `/api/broker/listings/${listing.id}` : "/api/broker/listings", {
        method: listing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save listing.");
      setListing(result);
      if (!listing) {
        // A refresh should reopen this draft instead of creating another listing.
        window.history.replaceState(null, "", `/broker/listings/${result.id}${site ? "?fromMap=1" : ""}`);
      }
      for (const photo of pendingPhotos) {
        if (photo.uploadId) continue;
        const upload = new FormData();
        upload.set("file", photo.file);
        const response = await fetch(`/api/broker/listings/${result.id}/images`, { method: "POST", body: upload });
        const image = await response.json();
        if (!response.ok) throw new Error(image.error ?? "Upload failed.");
        setPendingPhotos(items => items.map(item => item.id === photo.id ? { ...item, uploadId: image.id } : item));
      }
      for (const document of pendingDocuments) {
        if (document.uploadId) continue;
        const uploaded = await uploadListingDocument(result.id, document.name, document.file);
        setPendingDocuments(items => items.map(item => item === document ? { ...item, uploadId: uploaded.id } : item));
      }
      setSaved(revision);
      if (action === "auto") return;
      if (action === "publish") {
        const published = await fetch(`/api/broker/listings/${result.id}/publish`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expectedVersion: result.version }),
        });
        const updated = await published.json();
        if (!published.ok) throw new Error(updated.error ?? "Could not publish listing.");
        setListing(updated);
      }
      if (site || !initial) {
        leaving.current = true;
        window.location.replace(site ? "/" : `/broker/listings/${result.id}`);
      } else {
        setMessage(action === "publish" ? (ar ? "تم نشر العقار." : "Listing published.") : t("Changes saved"));
        router.refresh();
      }
    } catch (cause) {
      setError(cause instanceof Error ? t(cause.message) : t("Could not save listing."));
    } finally {
      setBusy(false);
    }
  }

  const autosave = useEffectEvent(() => {
    const form = formRef.current;
    if (form && !busy && form.querySelector<HTMLInputElement>('[name="title"]')?.value.trim()) void save(form, "auto");
  });
  useEffect(() => {
    if (!isDraft || busy || revision === attempted || (site && parcelLoading)) return;
    const timer = window.setTimeout(autosave, 1200);
    return () => window.clearTimeout(timer);
  }, [revision, attempted, busy, isDraft, site, parcelLoading]);

  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (event: BeforeUnloadEvent) => { if (!leaving.current) event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);

  useEffect(() => {
    if (!editing || (!dirty && !busy)) return;
    function guard(event: MouseEvent) {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || link.target === "_blank" || link.hasAttribute("download") || link.hash && link.pathname === location.pathname) return;
      if (!window.confirm(ar ? "مغادرة الصفحة دون حفظ التغييرات؟" : "Leave without saving your changes?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    document.addEventListener("click", guard, true);
    return () => document.removeEventListener("click", guard, true);
  }, [editing, dirty, busy, ar]);

  async function changeStatus(status: ListingStatus) {
    if (!listing || !window.confirm(locale === "ar" ? `تغيير حالة العقار إلى ${t(status[0].toUpperCase() + status.slice(1))}؟` : `Change this listing to ${status}?`)) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/broker/listings/${listing.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, expectedVersion: listing.version }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not change status.");
      setListing(result as Listing);
      setMessage(locale === "ar" ? "تم تغيير الحالة." : `Status changed to ${status}.`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not change status.");
    } finally {
      setBusy(false);
    }
  }

  const statusOptions: { value: ListingStatus; label: string }[] = !listing ? [] :
    listing.status === "archived" ? [] : [
      ...(listing.status !== "sold" && listing.offerType !== "rent" ? [{ value: "sold" as const, label: "Sold" }] : []),
      ...(listing.status === "available" && (listing.offerType === "rent" || listing.offerType === "both") ? [{ value: "rented" as const, label: "Rented" }] : []),
      { value: "archived", label: "Archived" },
    ];
  const attached = parcels.find((parcel) => parcel.key === parcelKey);
  const movedOutside = site && pin && pin !== site.pin && parcelKey && !parcelLoading && !attached;
  const reference = attached ?? (site?.key === parcelKey ? site : null);
  const featuredParcel = parcelKey ? attached : parcels[0];
  const otherParcels = parcels.filter((parcel) => parcel.key !== featuredParcel?.key);

  function submit(form: HTMLFormElement, action?: string) {
    if (action === "draft") return void save(form, "draft");
    if (editing && isDraft && action !== "publish") return void save(form, "draft");
    if (!editing && step < 4) return go(step + 1);
    // Browser validation cannot focus controls in a hidden step.
    const invalid = form.querySelector<HTMLElement>("input:invalid, select:invalid, textarea:invalid");
    if (invalid) {
      go(Number(invalid.closest<HTMLElement>("[data-step]")?.dataset.step ?? 0), invalid);
      return;
    }
    if (movedOutside) return go(2);
    if (isDraft && !initial && !pendingPhotos.length) {
      setError(t("Add at least one photo before publishing."));
      return go(3);
    }
    void save(form, isDraft ? "publish" : "update");
  }

  return <>
    <dialog ref={duplicateDialog} aria-labelledby="duplicate-heading"
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-white p-5 text-inherit backdrop:bg-black/40">
      <h2 id="duplicate-heading" className="text-lg font-semibold">{ar ? "عقار مشابه" : "Possible duplicate"}</h2>
      <p className="my-3 text-sm text-muted">{ar ? "رقم المالك والعقار المرتبط بالخريطة مطابقان لهذا الإعلان:" : "The owner phone and linked map property match this listing:"}</p>
      <bdi className="block wrap-anywhere font-semibold">{duplicate?.title}</bdi>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <a className="ui-button" href={"/broker/listings/" + duplicate?.id} target="_blank" rel="noreferrer">{ar ? "عرض الإعلان الموجود" : "View existing listing"}</a>
        <button type="button" className="min-h-11 rounded-lg border border-line px-3" onClick={() => duplicateDialog.current?.close("continue")}>{ar ? "المتابعة على أي حال" : "Continue anyway"}</button>
        <button type="button" className="min-h-11 text-muted" onClick={() => duplicateDialog.current?.close()}>{t("Cancel")}</button>
      </div>
    </dialog>
    {initial && listing && <div className="mt-4 flex flex-wrap items-center gap-2">
      <PublicationBadge state={listing.publicationState} locale={locale} />
      <span className="text-sm">{t(listing.status[0].toUpperCase() + listing.status.slice(1))}</span>
      <ListingModified updatedAt={listing.updatedAt} locale={locale} />
      <div className="flex w-full flex-wrap items-center gap-2 sm:ms-auto sm:w-auto">
        {isDraft && listing.status !== "archived" && <button type="button" className="ui-button" disabled={busy}
          onClick={() => formRef.current && submit(formRef.current, "publish")}>{t("Publish listing")}</button>}
        <button type="button" aria-controls="listing-sharing" className={isDraft ? "ui-button ui-button--secondary" : "ui-button"}
          onClick={() => {
            const panel = document.getElementById("listing-sharing");
            panel?.focus({ preventScroll: true });
            panel?.scrollIntoView({ block: "start" });
          }}>{t("Share links")}</button>
        {statusOptions.map(option => <button key={option.value} type="button" disabled={busy}
          onClick={() => void changeStatus(option.value)} className="ui-button ui-button--secondary">
          {t(option.value === "archived" ? "Archive" : option.label)}
        </button>)}
        {listing.status !== "available" && <button type="button" disabled={busy}
          onClick={() => void changeStatus("available")} className="ui-button ui-button--secondary">
          {t(listing.status === "archived" ? "Restore" : "Reopen listing")}
        </button>}
      </div>
      {listing.status !== "archived" && <p className="basis-full text-sm text-[var(--ui-text-secondary)]">
        {t(listing.publicationState === "draft" ? "This draft is private. Publish it before creating a client link." : "Only clients with a valid link can view this listing.")}
      </p>}
    </div>}
    {initial?.dataVersion === 0 && <p className="mt-5 border-s-2 border-[var(--ui-accent)] ps-3 text-sm text-[var(--ui-warning)]">{locale === "ar" ? "عقار قديم: راجع الموقع والأسعار قبل الحفظ. لا يتم تحويل الدينار الأردني تلقائياً." : "Legacy listing: review its location and prices before saving. JOD is not converted automatically."}</p>}
    <form noValidate ref={formRef} onChange={event => {
      if (event.target.getAttribute("name") || event.target.id === "listing-donums") changed();
    }} onSubmit={event => {
      event.preventDefault();
      submit(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ?? undefined);
    }} className={`workspace-form listing-flow${editing ? " listing-editor" : ""}`}>
      {!editing && <StepNavigation labels={labels} step={step} go={go} />}
      <div className="listing-panel">
      {!editing && <div className="listing-step-head">
        <h2 tabIndex={-1} ref={heading}>{labels[step]}</h2>
        {isDraft && <span role="status" className="text-xs text-[var(--ui-text-secondary)]">
          {busy ? t("Saving...") : dirty ? (ar ? "تغييرات غير محفوظة" : "Unsaved changes")
            : listing ? (ar ? "تم حفظ المسودة" : "Draft saved") : (ar ? "حفظ تلقائي بعد التسمية" : "Autosaves after naming")}
        </span>}
      </div>}
      {reference && <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-lg bg-[var(--ui-primary-subtle)] p-4 text-sm">
        <div>{t("Property number")}: <strong dir="ltr">{reference.number ?? t("Unlabeled")}</strong></div>
        <div>{t("Total land area")}: <strong dir="ltr">{reference.areaSqm.toLocaleString("en-US")} m²</strong></div>
      </div>}
      <ListingSection {...section(0)}>
        <label className="block text-sm font-medium sm:col-span-2">{t("Name")}
          <input required name="title" placeholder={ar ? "مثال: شقة في المزة" : "e.g. Apartment in Mazzeh"} minLength={3} maxLength={120} defaultValue={initial?.title ?? ""} className={inputClass} />
        </label>
        <ListingChoices property={propertyType} offer={offerType} onProperty={setPropertyType} onOffer={setOfferType} />
      </ListingSection>
      <ListingSection {...section(1)}>
        {offerType !== "rent" && <PriceInput kind="sale" label={t(offerType === "share" ? "Share price" : "Sale price")}
          amount={initial?.salePrice} currency={initial?.saleCurrency} />}
        {(offerType === "rent" || offerType === "both") && <>
          <PriceInput kind="rent" label={t("Rent price")} amount={initial?.rentPrice} currency={initial?.rentCurrency} />
          <label className="block text-sm font-medium">{t("Rent term")}
            <select name="rentTermMonths" defaultValue={initial?.rentTermMonths ?? 1} className={inputClass}>
              {[1, 3, 6, 12, 24, 36].map((months) => <option key={months} value={months}>{months} {t(months === 1 ? "month" : "months")}</option>)}
            </select>
          </label>
        </>}
        <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium">{t(reference ? "Offered area (m²)" : "Area (m2)")}
          <input required name="areaSquareMeters" type="number" inputMode="decimal" min="0.000001" max="1000000000" step="any"
            placeholder="0" value={areaSquareMeters} onChange={(event) => updateArea(event.target.value, "squareMeters")} className={inputClass} />
        </label>
        <label className="block text-sm font-medium">{t("Area (donums)")}
          <input id="listing-donums" required type="number" inputMode="decimal" min="0.000000001" max="1000000" step="any"
            placeholder="0" value={areaDonums} onChange={(event) => updateArea(event.target.value, "donums")} className={inputClass} />
        </label>
        </div>
      </ListingSection>
      <ListingSection {...section(2)}>
        <h3 className="text-sm font-semibold">{t("Location in Syria")}</h3>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <label className="block text-sm font-medium">{t("Governorate")}<input required name="governorate" maxLength={100} defaultValue={initial?.governorate ?? ""} className={inputClass} /></label>
          <label className="block text-sm font-medium">{t("City or town")}<input ref={cityRef} required name="city" maxLength={100} defaultValue={initial?.city ?? site?.locality ?? ""} className={inputClass} /></label>
          <label className="block text-sm font-medium">{t("Neighborhood")}<input required name="neighborhood" maxLength={100} defaultValue={initial?.neighborhood ?? ""} className={inputClass} /></label>
          <label className="block text-sm font-medium">{t("Street (optional)")}<input name="street" maxLength={160} defaultValue={initial?.street ?? ""} className={inputClass} /></label>
        </div>
        <div className="mt-5 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">{locale === "ar" ? "موقع العقار على الخريطة" : "Property map location"}</h3>
          {pin && <button type="button" onClick={clearPin} className="text-xs font-semibold text-[var(--ui-warning)] hover:underline">
            {locale === "ar" ? "إزالة الدبوس" : "Remove pin"}</button>}
        </div>
        <div className="mt-3">
          {visible(2) && <PropertyPinMap pin={pin} onChange={movePin} parcels={parcels} selectedParcelKey={parcelKey}
            suggestedParcelKey={parcelKey ? null : featuredParcel?.key} />}
        </div>
        <p className="mt-2 text-xs text-[var(--ui-text-secondary)]" role="status">{pin
          ? locale === "ar" ? "تم تحديد الموقع" : "Pin placed"
          : locale === "ar" ? "الموقع غير محدد" : "No pin selected"}</p>
        {pin && <div className="mt-4 border-s-4 border-[var(--ui-accent)] bg-[var(--ui-primary-subtle)] px-4 py-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{locale === "ar" ? "ربط المقسم" : "Attach property boundary"}</h3>
            {parcelKey && <button type="button" onClick={() => { setParcelKey(null); changed(); }} className="text-xs font-semibold text-[var(--ui-warning)] hover:underline">
              {locale === "ar" ? "إزالة الربط" : "Remove link"}</button>}
          </div>
          {movedOutside && <div role="alert" className="mt-2 text-sm text-[var(--ui-warning)]">
            {t("Cannot verify this pin against the linked property. Restore the original pin or remove the link.")}
            <button type="button" className="block min-h-11 font-semibold underline" onClick={() => {
              setParcelKey(site.key);
              movePin(site.pin);
            }}>{t("Restore original pin")}</button>
          </div>}
          {parcelLoading ? <p role="status" className="mt-2 text-xs text-[var(--ui-text-secondary)]">{locale === "ar" ? "جاري البحث عن العقارات المرسومة..." : "Finding mapped properties..."}</p> :
            parcels.length === 0 ? <p className="mt-3 text-sm text-[var(--ui-text-secondary)]">{locale === "ar" ? "لا يوجد عقار مرسوم عند هذا الموقع. حرّك الدبوس أو اترك العقار دون ربط." : "No mapped property found here. Move the pin or leave the listing unlinked."}</p> : <>
              {featuredParcel && <div className="mt-3 flex flex-col gap-3 border-t border-[var(--ui-border)] pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 text-sm">
                    <p className="text-xs font-semibold text-[var(--ui-primary)]">{parcelKey ? locale === "ar" ? "العقار المرتبط" : "Attached property" : featuredParcel.containsPin ? locale === "ar" ? "العقار عند الدبوس" : "Property under pin" : locale === "ar" ? "أقرب عقار" : "Closest property"}</p>
                    <p className="mt-1 font-semibold">{locale === "ar" ? "عقار" : "Property"} {featuredParcel.number ?? (locale === "ar" ? "دون رقم" : "Unnumbered")} · {locale === "ar" ? "منطقة" : "Zone"} {featuredParcel.zone}</p>
                    <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">{featuredParcel.areaSqm.toLocaleString()} m²{featuredParcel.needsReview ? locale === "ar" ? " · بحاجة للمراجعة" : " · Needs review" : ""}</p>
                    {!featuredParcel.containsPin && <p className="mt-1 text-xs font-medium text-[var(--ui-warning)]">{locale === "ar" ? "الدبوس خارج حدود هذا العقار. تحقق قبل الربط." : "Pin is outside this property's border. Check before attaching."}</p>}
                  </div>
                  {parcelKey ? <span role="status" className="text-sm font-semibold text-[var(--ui-primary-hover)]">{locale === "ar" ? "تم الربط" : "Attached"}</span> :
                    <button type="button" onClick={() => { setParcelKey(featuredParcel.key); changed(); }}
                      className="min-h-11 shrink-0 rounded-md bg-[var(--ui-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)]">
                      {locale === "ar" ? "ربط هذا العقار" : "Attach this property"}
                    </button>}
                </div>}
              {otherParcels.length > 0 && <details className="mt-3 border-t border-[var(--ui-border)] pt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-[var(--ui-primary)]">{locale === "ar" ? "عقارات أخرى قريبة" : "Other nearby properties"} ({otherParcels.length})</summary>
                <div className="mt-2 max-h-44 overflow-y-auto border-y border-[var(--ui-border)]">
                  {otherParcels.map((parcel) => <button key={parcel.key} type="button"
                    onClick={() => { setParcelKey(parcel.key); changed(); }}
                    className="flex min-h-11 w-full items-center justify-between gap-3 border-b border-[var(--ui-border)] px-2 py-2 text-start last:border-0 hover:bg-white">
                    <span>{locale === "ar" ? "عقار" : "Property"} {parcel.number ?? (locale === "ar" ? "دون رقم" : "Unnumbered")} · {locale === "ar" ? "منطقة" : "Zone"} {parcel.zone}</span>
                    <span className="shrink-0 text-end text-xs"><span className="block text-[var(--ui-text-secondary)]">{parcel.areaSqm.toLocaleString()} m²</span><span className="font-semibold text-[var(--ui-primary)]">{locale === "ar" ? "ربط" : "Attach"}</span></span>
                  </button>)}
                </div>
              </details>}
            </>}
          <p className="mt-2 text-xs text-[var(--ui-text-secondary)]">{locale === "ar" ? "حدود العقارات أولية وغير موثقة نهائياً." : "Property boundaries are provisional."}</p>
        </div>}
      </ListingSection>
      <ListingSection {...section(3)}>
      <div className="listing-details">
        <h2 className="text-base font-semibold">{t("Property details")}</h2>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          {propertyType === "land" && <div className="sm:col-span-2">
            <label className="block text-sm font-medium">{t("Current or intended land use")}
              <select required name="landUse" value={landChoice} className={inputClass} onChange={event => setLandChoice(event.target.value)}>
                <option value="">{ar ? "اختر التصنيف" : "Select classification"}</option>
                {Object.entries(landUses).map(([name, label]) => <option key={name} value={name}>{ar ? label : name}</option>)}
                <option value="Other">{t("Other")}</option>
              </select>
            </label>
            {landChoice === "Other" && <label className="mt-3 block text-sm font-medium">{ar ? "حدد الاستخدام" : "Specify land use"}
              <input required minLength={2} name="customLandUse" maxLength={120} value={landText} onChange={e => setLandText(e.target.value)} className={inputClass} />
            </label>}
          </div>}
          {(propertyType === "apartment" || propertyType === "house") && <>
            <RoomCounter label={t("Bedrooms")} name="bedrooms" initial={initial?.bedrooms} changed={changed} />
            <RoomCounter label={t("Bathrooms")} name="bathrooms" initial={initial?.bathrooms} changed={changed} />
          </>}
          {(["apartment", "shop", "office"] as PropertyType[]).includes(propertyType) &&
            <RoomCounter label={t("Floor")} name="floor" initial={initial?.floor} changed={changed} />}
          {(propertyType === "house" || propertyType === "building") &&
            <RoomCounter label={t("Number of floors")} name="floorCount" initial={initial?.floorCount} changed={changed} />}
        </div>
        {extraFields[propertyType].length > 0 && <details className="listing-disclosure">
          <summary>{t("Additional details (optional)")}</summary>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            {extraFields[propertyType].map((field) => field.kind === "boolean" ?
              <label key={field.key} className="flex items-center gap-2 text-sm font-medium">
                <input name={`extra:${field.key}`} type="checkbox" defaultChecked={initial?.extras[field.key] === true} />{t(field.label)}
              </label> : <label key={field.key} className="block text-sm font-medium">{t(field.label)}
                <input name={`extra:${field.key}`} type={field.kind === "number" ? "number" : "text"}
                  min={field.kind === "number" ? "0.01" : undefined}
                  max={field.kind === "number" ? "1000000000" : undefined}
                  step={field.kind === "number" ? "any" : undefined} maxLength={field.max}
                  defaultValue={initial?.extras[field.key]?.toString() ?? ""} className={inputClass} />
              </label>)}
          </div>
        </details>}
        <label className="mt-5 block text-sm font-medium">{t("Notes (optional)")}
          <textarea name="description" aria-describedby="listing-notes-hint" maxLength={5000} rows={4} defaultValue={initial?.description ?? ""} className={`${inputClass} resize-y`} />
        </label>
        <p id="listing-notes-hint" className="mt-1 text-xs text-[var(--ui-text-secondary)]">{t("Visible to clients on shared links.")}</p>
      </div>
      <section className="border-t border-[var(--ui-border)] pt-6">
        <h2 className="text-base font-semibold">{ar ? "الصور والمستندات" : "Photos and documents"}</h2>
        {isDraft && <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">
          {ar ? "يمكن حفظ المسودة بدون صور. يتطلب النشر صورة واحدة على الأقل." : "Photos are optional for drafts. Add at least one to publish."}
        </p>}
        {children}
        {!initial && <div className="mt-5">
          <div className="listing-upload">
            <h3 className="text-sm font-semibold">{t("Photos")} <span className="font-normal text-[var(--ui-text-secondary)]">({pendingPhotos.length}/10)</span></h3>
            <label className={`inline-flex min-h-11 cursor-pointer items-center rounded-md border border-[var(--ui-primary)] px-3 text-sm font-semibold text-[var(--ui-primary)] ${busy || pendingPhotos.length >= 10 ? "pointer-events-none opacity-50" : ""}`}>
              <ImagePlus size={20} aria-hidden="true" />{t("Add photos")}
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy || pendingPhotos.length >= 10}
                onChange={(event) => { queuePhotos(event.target.files); event.target.value = ""; }} className="sr-only" />
            </label>
          </div>
          {pendingPhotos.length > 0 && <ul className="listing-photos">
            {pendingPhotos.map((photo) => <li key={photo.id} className="relative min-w-0">
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-[var(--ui-border)] bg-[var(--ui-page)]">
                <Image src={photo.previewUrl} alt="" fill unoptimized sizes="200px" className="object-cover" />
              </div>
              <span className="mt-1 block truncate text-xs text-muted" title={photo.file.name}>{photo.file.name}</span>
              <button type="button" disabled={busy} aria-label={`${t("Remove")} ${photo.file.name}`}
                onClick={async () => {
                  if (!await removeFile("images", photo.uploadId)) return;
                  setPendingPhotos((current) => current.filter((item) => item.id !== photo.id));
                  URL.revokeObjectURL(photo.previewUrl);
                  photoUrls.current.delete(photo.previewUrl);
                }}
                className="absolute end-1 top-1 flex size-10 items-center justify-center rounded-full bg-white text-[var(--ui-error)] disabled:opacity-50">
                <Trash2 size={18} aria-hidden="true" />
              </button>
            </li>)}
          </ul>}
        </div>}
        {!initial && <div className="mt-5">
          <h3 className="text-sm font-semibold">{locale === "ar" ? "مستندات خاصة" : "Private documents"} <span className="font-normal text-[var(--ui-text-secondary)]">({pendingDocuments.length}/5)</span></h3>
          <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">{locale === "ar" ? "هذه الملفات خاصة ولا تُستخدم كصور للعقار" : "Private files are not used as listing photos"}</p>
          {pendingDocuments.length > 0 && <ul className="mt-4 divide-y divide-[var(--ui-border)] border-y border-[var(--ui-border)]">
            {pendingDocuments.map((item, index) => <li key={index} className="flex min-w-0 items-center gap-3 py-2">
              {item.file.type === "application/pdf" ? <FileText size={20} className="shrink-0 text-[var(--ui-primary)]" aria-hidden="true" /> : <ImageIcon size={20} className="shrink-0 text-[var(--ui-primary)]" aria-hidden="true" />}
              <span className="min-w-0 flex-1 truncate text-sm" title={item.name}>{item.name}</span>
              <button type="button" aria-label={`${locale === "ar" ? "حذف" : "Remove"} ${item.name}`} title={locale === "ar" ? "حذف" : "Remove"}
                disabled={busy} onClick={async () => {
                  if (await removeFile("documents", item.uploadId)) setPendingDocuments(items => items.filter(entry => entry !== item));
                }}
                className="flex size-10 shrink-0 items-center justify-center rounded-md text-[var(--ui-warning)] hover:bg-[var(--ui-accent-subtle)]"><Trash2 size={18} aria-hidden="true" /></button>
            </li>)}
          </ul>}
          {pendingDocuments.length < 5 && <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
            <label className="block min-w-0 text-sm font-medium">{locale === "ar" ? "اسم المستند" : "Document name"}
              <input value={documentName} maxLength={120} onChange={(event) => setDocumentName(event.target.value)} className={inputClass} /></label>
            <label className="block min-w-0 text-sm font-medium">{locale === "ar" ? "الملف (PDF أو صورة)" : "File (PDF or image)"}
              <input id="pending-document-file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(event) => setDocumentFile(event.target.files?.[0] ?? null)} className="mt-1.5 block w-full min-w-0 text-xs file:me-2 file:rounded-md file:border file:border-[var(--ui-border)] file:bg-white file:px-2 file:py-2.5 file:text-[var(--ui-primary)]" /></label>
            <button type="button" onClick={queueDocument} disabled={!documentFile || documentName.trim().length < 2 || busy}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-[var(--ui-primary)] px-4 text-sm font-semibold text-[var(--ui-primary)] disabled:opacity-50">
              <Plus size={17} aria-hidden="true" />{locale === "ar" ? "إضافة" : "Add"}</button>
          </div>}
        </div>}
      </section>
      </ListingSection>
      <ListingSection {...section(4)}>
        {review && <ListingPreview fields={review} property={propertyType} offer={offerType}
          cover={pendingPhotos[0]?.previewUrl ?? (initial?.coverImageId ? `/api/broker/listings/${initial.id}/images/${initial.coverImageId}` : undefined)} />}
      <div>
        <details className="listing-disclosure" open={!!initial?.ownerName || !!initial?.ownerPhone}>
        <summary>{ar ? "بيانات المالك (اختياري)" : "Owner details (optional)"}</summary>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <label className="block text-sm font-medium">{t("Owner name (optional)")}
            <input name="ownerName" maxLength={120} defaultValue={initial?.ownerName ?? ""} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">{t("Owner phone (optional)")}
            <input name="ownerPhone" type="tel" maxLength={40} defaultValue={initial?.ownerPhone ?? ""} className={inputClass} />
          </label>
        </div>
        </details>
        <h3 className="mt-5 text-sm font-semibold">{t("Contact")}</h3>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <label className="block text-sm font-medium">{t("Name")}
            <input required name="contactName" minLength={2} maxLength={120} autoComplete="name" defaultValue={initial?.contactName ?? contactDefaults?.contactName ?? ""} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">{t("Phone")}
            <input required name="contactPhone" type="tel" minLength={5} maxLength={40} autoComplete="tel" defaultValue={initial?.contactPhone ?? contactDefaults?.contactPhone ?? ""} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">{t("WhatsApp (optional)")}
            <input name="contactWhatsapp" type="tel" maxLength={40} defaultValue={initial?.contactWhatsapp ?? contactDefaults?.contactWhatsapp ?? ""} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">{t("Email (optional)")}
            <input name="contactEmail" type="email" maxLength={254} defaultValue={initial?.contactEmail ?? contactDefaults?.contactEmail ?? ""} className={inputClass} />
          </label>
        </div>
      </div>
      </ListingSection>
      {editing ? <div className="listing-actions">
        <div className="min-w-0 flex-1 text-xs text-muted">
          {error ? <p role="alert" className="wrap-anywhere text-red-700">{error}</p> :
            <p role="status">{busy ? t("Saving...") : dirty ? (ar ? "تغييرات غير محفوظة" : "Unsaved changes")
              : message || (isDraft ? (ar ? "تم حفظ المسودة" : "Draft saved") : "")}</p>}
        </div>
        <button type="submit" className="listing-primary" disabled={busy}>
          {t("Save changes")}
        </button>
      </div> : <>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="text-sm text-[var(--ui-primary-hover)]">{message}</p>}
      <div className="listing-actions">
        {step > 0 && <button type="button" className="listing-back" onClick={() => go(step - 1)}
          aria-label={ar ? "السابق" : "Back"} title={ar ? "السابق" : "Back"}>
          <ArrowLeft size={18} className="rtl:rotate-180" /><span>{ar ? "السابق" : "Back"}</span>
        </button>}
        {site && step === 0 && <button type="button" disabled={busy} onClick={() => window.location.replace("/")}>
          {t(listing ? "Back to map" : "Cancel")}</button>}
        {isDraft && <button type="submit" className="listing-save" value="draft" disabled={busy || !!movedOutside}>
          {ar ? "حفظ كمسودة" : "Save as draft"}
        </button>}
        {step < 4 ? <button key="continue" type="button" className="listing-primary" onClick={() => go(step + 1)}>
          {ar ? "متابعة" : "Continue"}<ArrowRight size={18} className="rtl:rotate-180" />
        </button> : <button key="finish" type="submit" className="listing-primary" value="finish"
          disabled={busy || (!!site && parcelLoading) || listing?.status === "archived" && isDraft}>
          {t(isDraft ? "Publish listing" : "Save changes")}
        </button>}
      </div>
      </>}
      </div>
    </form>
  </>;
}
