"use client";

import { FormEvent, useState } from "react";
import { Download, FileText, Image as ImageIcon, Plus, Trash2 } from "lucide-react";
import type { ListingDocument } from "@/lib/listing-document-service";
import { useLocale } from "@/components/locale-provider";

export async function uploadListingDocument(listingId: string, name: string, file: File): Promise<ListingDocument> {
  const form = new FormData();
  form.set("name", name);
  form.set("file", file);
  const response = await fetch(`/api/broker/listings/${listingId}/documents`, { method: "POST", body: form });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Could not upload document.");
  return result as ListingDocument;
}

export function DocumentManager({ listingId, initial, readOnly = false }: { listingId: string; initial: ListingDocument[]; readOnly?: boolean }) {
  const { locale } = useLocale();
  const ar = locale === "ar";
  const [documents, setDocuments] = useState(initial);
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    const input = event.currentTarget.elements.namedItem("file") as HTMLInputElement;
    setBusy(true); setError(""); setMessage("");
    try {
      const document = await uploadListingDocument(listingId, name, file);
      setDocuments((current) => [...current, document]);
      setName(""); setFile(null);
      input.value = "";
      setMessage(ar ? "تمت إضافة المستند." : "Document added.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not upload document.");
    } finally { setBusy(false); }
  }

  async function remove(documentId: string) {
    if (!window.confirm(ar ? "حذف هذا المستند؟" : "Delete this document?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/broker/listings/${listingId}/documents/${documentId}`, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json()).error ?? "Could not delete document.");
      setDocuments((current) => current.filter((document) => document.id !== documentId));
      setMessage(ar ? "تم حذف المستند." : "Document deleted.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete document.");
    } finally { setBusy(false); }
  }

  return <section className="mt-10 max-w-3xl border-t border-[var(--ui-border)] pt-6" aria-labelledby="documents-heading">
    <div className="flex items-center justify-between gap-3">
      <div>
        <h2 id="documents-heading" className="text-base font-semibold">{ar ? "مستندات خاصة" : "Private documents"} <span className="font-normal text-[var(--ui-text-secondary)]">({documents.length}/5)</span></h2>
        <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">{ar ? "مرئية للوسيط فقط" : "Visible only to your brokerage"}</p>
      </div>
    </div>
    {documents.length > 0 && <ul className="mt-4 divide-y divide-[var(--ui-border)] border-y border-[var(--ui-border)]">
      {documents.map((document) => <li key={document.id} className="flex min-w-0 items-center gap-3 py-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-[var(--ui-primary-subtle)] text-[var(--ui-primary)]">
          {document.mimeType === "application/pdf" ? <FileText size={20} aria-hidden="true" /> : <ImageIcon size={20} aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={document.name}>{document.name}</p>
          <p className="text-xs text-[var(--ui-text-secondary)]">{document.mimeType === "application/pdf" ? "PDF" : ar ? "صورة" : "Image"} · {document.sizeBytes < 1024 * 1024 ? `${Math.max(1, Math.ceil(document.sizeBytes / 1024))} KB` : `${(document.sizeBytes / 1024 / 1024).toFixed(1)} MB`}</p>
        </div>
        <a href={`/api/broker/listings/${listingId}/documents/${document.id}`} download
          aria-label={`${ar ? "تنزيل" : "Download"} ${document.name}`} title={ar ? "تنزيل" : "Download"}
          className="flex size-10 shrink-0 items-center justify-center rounded-md text-[var(--ui-primary)] hover:bg-[var(--ui-primary-subtle)]"><Download size={18} aria-hidden="true" /></a>
        {!readOnly && <button type="button" disabled={busy} onClick={() => void remove(document.id)}
          aria-label={`${ar ? "حذف" : "Delete"} ${document.name}`} title={ar ? "حذف" : "Delete"}
          className="flex size-10 shrink-0 items-center justify-center rounded-md text-[var(--ui-warning)] hover:bg-[var(--ui-accent-subtle)] disabled:opacity-50"><Trash2 size={18} aria-hidden="true" /></button>}
      </li>)}
    </ul>}
    {!readOnly && documents.length < 5 && <form onSubmit={(event) => void add(event)} className="workspace-form mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
      <label className="block min-w-0 text-sm font-medium">{ar ? "اسم المستند" : "Document name"}
        <input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)}
          className="mt-1.5 w-full rounded-md border border-[var(--ui-border)] bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--ui-primary)]" />
      </label>
      <label className="block min-w-0 text-sm font-medium">{ar ? "الملف (PDF أو صورة)" : "File (PDF or image)"}
        <input required name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="mt-1.5 block w-full min-w-0 text-xs file:me-2 file:rounded-md file:border file:border-[var(--ui-border)] file:bg-white file:px-2 file:py-2.5 file:text-[var(--ui-primary)]" />
      </label>
      <button disabled={busy || !file} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-[var(--ui-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--ui-primary-hover)] disabled:opacity-50">
        <Plus size={17} aria-hidden="true" />{ar ? "إضافة" : "Add"}
      </button>
    </form>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="mt-3 text-sm text-[var(--ui-primary-hover)]">{message}</p>}
  </section>;
}
