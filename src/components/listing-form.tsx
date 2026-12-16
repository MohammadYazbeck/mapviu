"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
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
import type { ParcelCandidate } from "@/lib/parcel-catalog";
import { uploadListingDocument } from "@/components/document-manager";
import { FileText, Image as ImageIcon, Plus, Trash2 } from "lucide-react";

const PropertyPinMap = dynamic(() => import("@/components/property-pin-map"), { ssr: false,
  loading: () => <div className="aspect-[4/3] w-full rounded-md bg-[var(--ui-border)] sm:aspect-[16/9]" /> });

const inputClass = "mt-1.5 w-full rounded-md border border-[var(--ui-border)] bg-white px-3 py-2.5 text-sm text-[var(--ui-text)] outline-none focus:border-[var(--ui-primary)]";
type PendingPhoto = { id: string; file: File; previewUrl: string };

export function ListingForm({ initial, contactDefaults }: { initial?: Listing; contactDefaults?: BrokerProfile }) {
  const { locale, t } = useLocale();
  const router = useRouter();
  const [listing, setListing] = useState(initial);
  const [offerType, setOfferType] = useState<OfferType>(initial?.offerType ?? "sale");
  const [propertyType, setPropertyType] = useState<PropertyType>(initial?.propertyType ?? "apartment");
  const [areaSquareMeters, setAreaSquareMeters] = useState(initial?.areaSquareMeters?.toString() ?? "");
  const [areaDonums, setAreaDonums] = useState(initial?.areaSquareMeters ? areaInputValue(toDonums(initial.areaSquareMeters)) : "");
  const [pin, setPin] = useState<PropertyPin | null>(initial?.latitude != null && initial?.longitude != null
    ? { latitude: initial.latitude, longitude: initial.longitude } : null);
  const [parcels, setParcels] = useState<ParcelCandidate[]>([]);
  const [parcelKey, setParcelKey] = useState<string | null>(initial?.parcelKey ?? null);
  const [parcelLoading, setParcelLoading] = useState(Boolean(initial?.latitude != null && initial?.longitude != null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [documentName, setDocumentName] = useState("");
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [pendingDocuments, setPendingDocuments] = useState<{ name: string; file: File }[]>([]);
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [uploadedPhotoCount, setUploadedPhotoCount] = useState(0);
  const photoUrls = useRef(new Set<string>());

  useEffect(() => {
    const urls = photoUrls.current;
    return () => { for (const url of urls) URL.revokeObjectURL(url); };
  }, []);

  function queuePhotos(files: FileList | null) {
    const selected = Array.from(files ?? []);
    if (selected.length === 0) return;
    if (selected.length + pendingPhotos.length + uploadedPhotoCount > 10) {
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
    setDocumentName(""); setDocumentFile(null); setError("");
    const input = document.getElementById("pending-document-file") as HTMLInputElement | null;
    if (input) input.value = "";
  }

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
    setPin(next);
    setParcelKey(null);
    setParcels([]);
    setParcelLoading(true);
  }

  function clearPin() {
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

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const data = new FormData(event.currentTarget);
    const number = (name: string) => {
      const value = String(data.get(name) ?? "").trim();
      return value === "" ? null : Number(value);
    };
    const body = {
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
      landUse: String(data.get("landUse") ?? ""),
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
      const response = await fetch(listing ? `/api/broker/listings/${listing.id}` : "/api/broker/listings", {
        method: listing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save listing.");
      if (!listing) setListing(result as Listing);
      for (const photo of pendingPhotos) {
        try {
          const form = new FormData();
          form.set("file", photo.file);
          const upload = await fetch(`/api/broker/listings/${result.id}/images`, { method: "POST", body: form });
          if (!upload.ok) {
            const failure = await upload.json().catch(() => ({}));
            throw new Error(failure.error ?? "Upload failed.");
          }
          setPendingPhotos((current) => current.filter((item) => item.id !== photo.id));
          setUploadedPhotoCount((current) => current + 1);
          URL.revokeObjectURL(photo.previewUrl);
          photoUrls.current.delete(photo.previewUrl);
        } catch (cause) {
          setError(`${locale === "ar" ? "تم حفظ العقار، لكن تعذر رفع بعض الصور" : "Listing saved, but some photos did not upload"}: ${cause instanceof Error ? cause.message : "Upload failed."}`);
          return;
        }
      }
      if (!listing || pendingDocuments.length > 0) {
        for (const pending of pendingDocuments) {
          try {
            await uploadListingDocument(result.id, pending.name, pending.file);
            setPendingDocuments((current) => current.filter((item) => item !== pending));
          } catch (cause) {
            setListing(result as Listing);
            setError(`${locale === "ar" ? "تم إنشاء العقار، لكن تعذر رفع بعض المستندات" : "Listing created, but some documents did not upload"}: ${cause instanceof Error ? cause.message : "Upload failed."}`);
            return;
          }
        }
      }
      if (!initial) {
        router.push(`/broker/listings/${result.id}`);
      } else {
        setListing(result as Listing);
        setMessage(t("Changes saved"));
        router.refresh();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save listing.");
    } finally {
      setBusy(false);
    }
  }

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

  async function publish() {
    if (!listing || !window.confirm(locale === "ar" ? "نشر هذا العقار للمشاركة؟" : "Publish this listing for sharing?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/broker/listings/${listing.id}/publish`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: listing.version }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not publish listing.");
      setListing(result as Listing); setMessage(locale === "ar" ? "تم نشر العقار." : "Listing published."); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not publish listing."); }
    finally { setBusy(false); }
  }

  const statusOptions: { value: ListingStatus; label: string }[] = !listing ? [] :
    listing.status === "archived" ? [] : [
      ...(listing.status !== "sold" && listing.offerType !== "rent" ? [{ value: "sold" as const, label: "Sold" }] : []),
      ...(listing.status === "available" && (listing.offerType === "rent" || listing.offerType === "both") ? [{ value: "rented" as const, label: "Rented" }] : []),
      { value: "archived", label: "Archived" },
    ];
  const featuredParcel = parcels.find((parcel) => parcel.key === parcelKey) ?? parcels[0];
  const otherParcels = parcels.filter((parcel) => parcel.key !== featuredParcel?.key);

  return <>
    {listing && <div className="mt-5 flex flex-wrap items-center gap-3 border-b border-[var(--ui-border)] pb-5">
      <PublicationBadge state={listing.publicationState} locale={locale} />
      <span className="text-sm">{t(listing.status[0].toUpperCase() + listing.status.slice(1))}</span>
      <span className="text-xs text-[var(--ui-text-secondary)]">{locale === "ar" ? "آخر تحديث" : "Updated"} {listing.updatedAt} UTC</span>
      {listing.status !== "archived" && <p className="basis-full text-sm text-[var(--ui-text-secondary)]">
        {t(listing.publicationState === "draft" ? "This draft is private. Publish it before creating a client link." : "Only clients with a valid link can view this listing.")}
      </p>}
    </div>}
    {initial?.dataVersion === 0 && <p className="mt-5 border-s-2 border-[var(--ui-accent)] ps-3 text-sm text-[var(--ui-warning)]">{locale === "ar" ? "عقار قديم: راجع الموقع والأسعار قبل الحفظ. لا يتم تحويل الدينار الأردني تلقائياً." : "Legacy listing: review its location and prices before saving. JOD is not converted automatically."}</p>}
    <form onSubmit={save} className="workspace-form mt-7 max-w-3xl space-y-8">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-medium sm:col-span-2">{t("Name")}
          <input required name="title" minLength={3} maxLength={120} defaultValue={initial?.title ?? ""} className={inputClass} />
        </label>
        <label className="block text-sm font-medium">{t("Property type")}
          <select name="propertyType" value={propertyType} onChange={(event) => setPropertyType(event.target.value as PropertyType)} className={inputClass}>
            <option value="land">{t("Land")}</option><option value="apartment">{t("Apartment")}</option>
            <option value="house">{t("House / villa")}</option><option value="shop">{t("Shop")}</option>
            <option value="office">{t("Office")}</option><option value="building">{t("Building")}</option>
            <option value="warehouse">{t("Warehouse")}</option><option value="other">{t("Other")}</option>
          </select>
        </label>
        <label className="block text-sm font-medium">{t("Offer")}
          <select name="offerType" value={offerType} onChange={(event) => setOfferType(event.target.value as OfferType)} className={inputClass}>
            <option value="sale">{t("Sale")}</option><option value="rent">{t("Rent")}</option><option value="both">{t("Sale and rent")}</option><option value="share">{t("Share")}</option>
          </select>
        </label>
        {offerType !== "rent" && <>
          <label className="block text-sm font-medium">{t(offerType === "share" ? "Share price" : "Sale price")}
            <input required name="salePrice" type="number" min="1" max="2000000000000" step="1" defaultValue={initial?.salePrice ?? ""} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">{t("Sale currency")}
            <select name="saleCurrency" defaultValue={initial?.saleCurrency === "USD" ? "USD" : "SYP"} className={inputClass}>
              <option value="SYP">SYP</option><option value="USD">USD</option>
            </select>
          </label>
        </>}
        {(offerType === "rent" || offerType === "both") && <>
          <label className="block text-sm font-medium">{t("Rent price")}
            <input required name="rentPrice" type="number" min="1" max="2000000000000" step="1" defaultValue={initial?.rentPrice ?? ""} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">{t("Rent currency")}
            <select name="rentCurrency" defaultValue={initial?.rentCurrency === "USD" ? "USD" : "SYP"} className={inputClass}>
              <option value="SYP">SYP</option><option value="USD">USD</option>
            </select>
          </label>
          <label className="block text-sm font-medium">{t("Rent term")}
            <select name="rentTermMonths" defaultValue={initial?.rentTermMonths ?? 1} className={inputClass}>
              {[1, 3, 6, 12, 24, 36].map((months) => <option key={months} value={months}>{months} {t(months === 1 ? "month" : "months")}</option>)}
            </select>
          </label>
        </>}
        <label className="block text-sm font-medium">{t("Area (m2)")}
          <input required name="areaSquareMeters" type="number" inputMode="decimal" min="0.000001" max="1000000000" step="any"
            value={areaSquareMeters} onChange={(event) => updateArea(event.target.value, "squareMeters")} className={inputClass} />
        </label>
        <label className="block text-sm font-medium">{t("Area (donums)")}
          <input required type="number" inputMode="decimal" min="0.000000001" max="1000000" step="any"
            value={areaDonums} onChange={(event) => updateArea(event.target.value, "donums")} className={inputClass} />
        </label>
      </div>
      <div className="border-t border-[var(--ui-border)] pt-6">
        <h2 className="text-base font-semibold">{t("Property details")}</h2>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          {propertyType === "land" && <label className="block text-sm font-medium sm:col-span-2">{t("Current or intended land use")}
            <input required name="landUse" maxLength={120} defaultValue={initial?.landUse ?? ""} className={inputClass} />
          </label>}
          {(propertyType === "apartment" || propertyType === "house") && <>
            <label className="block text-sm font-medium">{t("Bedrooms")}<input required name="bedrooms" type="number" min="0" max="1000" step="1" defaultValue={initial?.bedrooms ?? ""} className={inputClass} /></label>
            <label className="block text-sm font-medium">{t("Bathrooms")}<input required name="bathrooms" type="number" min="0" max="1000" step="1" defaultValue={initial?.bathrooms ?? ""} className={inputClass} /></label>
          </>}
          {(["apartment", "shop", "office"] as PropertyType[]).includes(propertyType) &&
            <label className="block text-sm font-medium">{t("Floor")}<input required name="floor" type="number" min="0" max="1000" step="1" defaultValue={initial?.floor ?? ""} className={inputClass} /></label>}
          {(propertyType === "house" || propertyType === "building") &&
            <label className="block text-sm font-medium">{t("Number of floors")}<input required name="floorCount" type="number" min="0" max="1000" step="1" defaultValue={initial?.floorCount ?? ""} className={inputClass} /></label>}
        </div>
        {extraFields[propertyType].length > 0 && <div className="mt-6 border-t border-[var(--ui-border)] pt-5">
          <h3 className="text-sm font-semibold">{t("Additional details (optional)")}</h3>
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
        </div>}
      </div>
      <div className="border-t border-[var(--ui-border)] pt-6">
        <h2 className="text-base font-semibold">{t("Location in Syria")}</h2>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <label className="block text-sm font-medium">{t("Governorate")}<input required name="governorate" maxLength={100} defaultValue={initial?.governorate ?? ""} className={inputClass} /></label>
          <label className="block text-sm font-medium">{t("City or town")}<input required name="city" maxLength={100} defaultValue={initial?.city ?? ""} className={inputClass} /></label>
          <label className="block text-sm font-medium">{t("Neighborhood")}<input required name="neighborhood" maxLength={100} defaultValue={initial?.neighborhood ?? ""} className={inputClass} /></label>
          <label className="block text-sm font-medium">{t("Street (optional)")}<input name="street" maxLength={160} defaultValue={initial?.street ?? ""} className={inputClass} /></label>
        </div>
      </div>
      <div className="border-t border-[var(--ui-border)] pt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{locale === "ar" ? "موقع العقار على الخريطة" : "Property map location"}</h2>
          {pin && <button type="button" onClick={clearPin} className="text-xs font-semibold text-[var(--ui-warning)] hover:underline">
            {locale === "ar" ? "إزالة الدبوس" : "Remove pin"}</button>}
        </div>
        <div className="mt-3">
          <PropertyPinMap pin={pin} onChange={movePin} parcels={parcels} selectedParcelKey={parcelKey}
            suggestedParcelKey={parcelKey ? null : featuredParcel?.key} />
        </div>
        <p className="mt-2 text-xs text-[var(--ui-text-secondary)]" role="status">{pin
          ? locale === "ar" ? "تم تحديد الموقع" : "Pin placed"
          : locale === "ar" ? "الموقع غير محدد" : "No pin selected"}</p>
        {pin && <div className="mt-4 border-s-4 border-[var(--ui-accent)] bg-[var(--ui-primary-subtle)] px-4 py-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{locale === "ar" ? "ربط المقسم" : "Attach property boundary"}</h3>
            {parcelKey && <button type="button" onClick={() => setParcelKey(null)} className="text-xs font-semibold text-[var(--ui-warning)] hover:underline">
              {locale === "ar" ? "إزالة الربط" : "Remove link"}</button>}
          </div>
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
                    <button type="button" onClick={() => setParcelKey(featuredParcel.key)}
                      className="min-h-11 shrink-0 rounded-md bg-[var(--ui-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)]">
                      {locale === "ar" ? "ربط هذا العقار" : "Attach this property"}
                    </button>}
                </div>}
              {otherParcels.length > 0 && <details className="mt-3 border-t border-[var(--ui-border)] pt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-[var(--ui-primary)]">{locale === "ar" ? "عقارات أخرى قريبة" : "Other nearby properties"} ({otherParcels.length})</summary>
                <div className="mt-2 max-h-44 overflow-y-auto border-y border-[var(--ui-border)]">
                  {otherParcels.map((parcel) => <button key={parcel.key} type="button"
                    onClick={() => setParcelKey(parcel.key)}
                    className="flex min-h-11 w-full items-center justify-between gap-3 border-b border-[var(--ui-border)] px-2 py-2 text-start last:border-0 hover:bg-white">
                    <span>{locale === "ar" ? "عقار" : "Property"} {parcel.number ?? (locale === "ar" ? "دون رقم" : "Unnumbered")} · {locale === "ar" ? "منطقة" : "Zone"} {parcel.zone}</span>
                    <span className="shrink-0 text-end text-xs"><span className="block text-[var(--ui-text-secondary)]">{parcel.areaSqm.toLocaleString()} m²</span><span className="font-semibold text-[var(--ui-primary)]">{locale === "ar" ? "ربط" : "Attach"}</span></span>
                  </button>)}
                </div>
              </details>}
            </>}
          <p className="mt-2 text-xs text-[var(--ui-text-secondary)]">{locale === "ar" ? "حدود العقارات أولية وغير موثقة نهائياً." : "Property boundaries are provisional."}</p>
        </div>}
      </div>
      <label className="block text-sm font-medium">{t("Notes (optional)")}
        <textarea name="description" aria-describedby="listing-notes-hint" maxLength={5000} rows={4} defaultValue={initial?.description ?? ""} className={`${inputClass} resize-y`} />
      </label>
      <p id="listing-notes-hint" className="text-xs text-[var(--ui-text-secondary)]">{t("Visible to clients on shared links.")}</p>
      <div className="border-t border-[var(--ui-border)] pt-6">
        <h2 className="text-base font-semibold">{t("Owner details")}</h2>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <label className="block text-sm font-medium">{t("Owner name (optional)")}
            <input name="ownerName" maxLength={120} defaultValue={initial?.ownerName ?? ""} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">{t("Owner phone (optional)")}
            <input name="ownerPhone" type="tel" maxLength={40} defaultValue={initial?.ownerPhone ?? ""} className={inputClass} />
          </label>
        </div>
      </div>
      <div className="border-t border-[var(--ui-border)] pt-6">
        <h2 className="text-base font-semibold">{t("Contact")}</h2>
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
      {!initial && <div className="border-t border-[var(--ui-border)] pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{t("Photos")} <span className="font-normal text-[var(--ui-text-secondary)]">({pendingPhotos.length + uploadedPhotoCount}/10)</span></h2>
          <label className={`inline-flex min-h-11 cursor-pointer items-center rounded-md border border-[var(--ui-primary)] px-3 text-sm font-semibold text-[var(--ui-primary)] ${busy || pendingPhotos.length + uploadedPhotoCount >= 10 ? "pointer-events-none opacity-50" : ""}`}>
            {t("Add photos")}
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy || pendingPhotos.length + uploadedPhotoCount >= 10}
              onChange={(event) => { queuePhotos(event.target.files); event.target.value = ""; }} className="sr-only" />
          </label>
        </div>
        {pendingPhotos.length > 0 && <ul className="mt-4 divide-y divide-[var(--ui-border)] border-y border-[var(--ui-border)]">
          {pendingPhotos.map((photo) => <li key={photo.id} className="flex min-w-0 items-center gap-3 py-2">
            <div className="relative h-14 w-[4.5rem] shrink-0 overflow-hidden rounded border border-[var(--ui-border)] bg-[var(--ui-page)]">
              <Image src={photo.previewUrl} alt="" fill unoptimized sizes="72px" className="object-cover" />
            </div>
            <span className="min-w-0 flex-1 truncate text-sm" title={photo.file.name}>{photo.file.name}</span>
            <button type="button" disabled={busy} aria-label={`${t("Remove")} ${photo.file.name}`}
              onClick={() => {
                setPendingPhotos((current) => current.filter((item) => item.id !== photo.id));
                URL.revokeObjectURL(photo.previewUrl);
                photoUrls.current.delete(photo.previewUrl);
              }}
              className="flex size-10 shrink-0 items-center justify-center rounded-md text-[var(--ui-warning)] hover:bg-[var(--ui-accent-subtle)] disabled:opacity-50">
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </li>)}
        </ul>}
      </div>}
      {!initial && <div className="border-t border-[var(--ui-border)] pt-6">
        <h2 className="text-base font-semibold">{locale === "ar" ? "مستندات خاصة" : "Private documents"} <span className="font-normal text-[var(--ui-text-secondary)]">({pendingDocuments.length}/5)</span></h2>
        <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">{locale === "ar" ? "هذه الملفات خاصة ولا تُستخدم كصور للعقار" : "Private files are not used as listing photos"}</p>
        {pendingDocuments.length > 0 && <ul className="mt-4 divide-y divide-[var(--ui-border)] border-y border-[var(--ui-border)]">
          {pendingDocuments.map((item, index) => <li key={index} className="flex min-w-0 items-center gap-3 py-2">
            {item.file.type === "application/pdf" ? <FileText size={20} className="shrink-0 text-[var(--ui-primary)]" aria-hidden="true" /> : <ImageIcon size={20} className="shrink-0 text-[var(--ui-primary)]" aria-hidden="true" />}
            <span className="min-w-0 flex-1 truncate text-sm" title={item.name}>{item.name}</span>
            <button type="button" aria-label={`${locale === "ar" ? "حذف" : "Remove"} ${item.name}`} title={locale === "ar" ? "حذف" : "Remove"}
              onClick={() => setPendingDocuments((current) => current.filter((_, itemIndex) => itemIndex !== index))}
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
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="text-sm text-[var(--ui-primary-hover)]">{message}</p>}
      <button disabled={busy} className="rounded-md bg-[var(--ui-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)] disabled:opacity-60">
        {t(busy ? "Saving..." : listing ? "Save changes" : "Create listing")}
      </button>
    </form>
    {listing?.publicationState === "draft" && <section className="mt-8 max-w-3xl border-t border-[var(--ui-border)] pt-6">
      <h2 className="text-base font-semibold">{t("Publication")}</h2>
      <p className="mt-2 text-sm text-[var(--ui-text-secondary)]">{locale === "ar" ? "انشر العقار قبل إنشاء روابط للعملاء." : "Publish this listing before creating client links."}</p>
      <button type="button" disabled={busy} onClick={() => void publish()}
        className="mt-4 rounded-md border border-[var(--ui-primary)] px-4 py-2 text-sm font-semibold text-[var(--ui-primary)] disabled:opacity-60">{t("Publish listing")}</button>
    </section>}
    {listing && <section className="mt-10 max-w-3xl border-t border-[var(--ui-border)] pt-6">
      <h2 className="text-base font-semibold">{t("Status")}</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {statusOptions.map((option) => <button key={option.value} type="button" disabled={busy}
          onClick={() => void changeStatus(option.value)}
          className="rounded-md border border-[var(--ui-border)] bg-white px-3 py-2 text-sm font-medium text-[var(--ui-text)] hover:border-[var(--ui-primary)] disabled:opacity-60">
          {t(option.label)}
        </button>)}
      </div>
      {listing.status !== "available" && <button type="button" disabled={busy}
        onClick={() => void changeStatus("available")}
        className="mt-4 text-sm font-medium text-[var(--ui-primary)] hover:underline disabled:opacity-60">
        {t(listing.status === "archived" ? "Restore" : "Reopen listing")}
      </button>}
    </section>}
  </>;
}
