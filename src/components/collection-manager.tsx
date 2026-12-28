"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, X, Plus, Search, Images, Check, ChevronDown, Eye } from "lucide-react";
import { ShareActions } from "./share-actions";
import { useLocale } from "./locale-provider";
import { collectionLimit, collectionTitle, visibilityKeys, visibilityLabels,
  type CollectionDraft, type CollectionOrder, type CollectionProperty, type PropertyCollection } from "@/lib/collections";

const button = "inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-white px-3 text-sm font-medium hover:border-primary disabled:opacity-50";
const primary = "ui-button disabled:opacity-50";
const field = "mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-line bg-white px-3 focus:border-primary";
const fresh: CollectionDraft = { title: "", orderId: null, items: [], visibility: { showContact: true, showLocation: true, showPrice: true } };

export function CollectionManager({ collections, properties, orders, startNew, readOnly, initialTime }: {
  initialTime: number;
  collections: PropertyCollection[]; properties: CollectionProperty[]; orders: CollectionOrder[]; startNew: boolean; readOnly: boolean;
}) {
  const { locale } = useLocale();
  const ar = locale === "ar";
  const [now, setNow] = useState(initialTime);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  const [rows, setRows] = useState(collections);
  const [draft, setDraft] = useState<CollectionDraft | null>(startNew && !readOnly ? fresh : null);
  const [editing, setEditing] = useState<PropertyCollection>();
  const [hours, setHours] = useState(24);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const labels = ar ? { showPrice: "إظهار السعر", showContact: "إظهار التواصل", showLocation: "إظهار الموقع الدقيق" } : visibilityLabels;
  const create = ar ? "مجموعة جديدة" : "New collection";
  const edit = ar ? "تعديل المجموعة" : "Edit collection";

  function switchView(open: boolean, row?: PropertyCollection) {
    setEditing(row);
    setDraft(!open ? null : row ? { title: row.title, items: row.items, visibility: row.visibility, orderId: row.orderId } : fresh);
    setQuery(""); setHours(24); setError(""); setNotice("");
    window.scrollTo(0, 0);
  }

  async function submit(action: "create" | "edit" | "extend" | "revoke", row?: PropertyCollection) {
    if (busy) return;
    if (action === "revoke" && !confirm(ar ? "إلغاء الرابط نهائياً لكل العقارات؟" : "Permanently revoke this link for all properties?")) return;
    if (action === "extend" && !confirm(ar ? "تجديد الرابط نفسه لمدة ٧ أيام من الآن؟" : "Renew the same link for 7 days from now?")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/broker/collections", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id: row?.id, version: row?.version, draft, hours: action === "extend" ? 168 : hours }) });
      const result = await response.json();
      if (!response.ok) {
        setError(ar ? "تعذر الحفظ. تحقق من العقارات والصلاحيات وحدّث الصفحة." : result.error || "Could not save. Refresh and retry.");
        return;
      }
      setRows(old => [result, ...old.filter(c => c.id !== result.id)]);
      switchView(false);
      setNotice(action === "create" ? (ar ? "الرابط جاهز للنسخ" : "Link ready to copy") : (ar ? "تم تحديث المجموعة" : "Collection updated"));
    } catch {
      setError(ar ? "تعذر الاتصال بالخادم." : "Could not reach the server.");
    } finally { setBusy(false); }
  }

  const alert = error && <p role="alert" className="text-sm text-red-700">{error}</p>;
  const byId = new Map(properties.map(p => [p.id, p]));
  if (!draft) return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{ar ? "روابط المشاركة" : "Shared links"} ({rows.length})</h2>
      {!readOnly && <button className={primary} onClick={() => switchView(true)} disabled={busy}><Plus size={17} />{create}</button>}
    </div>
    {alert}
    {notice && <p role="status" className="text-primary">{notice}</p>}
    {!rows.length && <p className="workspace-empty"><Images className="mx-auto mb-3 text-primary" size={32} />{ar ? "لا توجد مجموعات بعد. شارك حتى ١٠ عقارات برابط واحد." : "No collections yet. Share up to 10 properties with one link."}</p>}
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {rows.map(c => {
        const order = orders.find(o => o.id === c.orderId);
        const expired = Date.parse(c.expiresAt) <= now;
        const active = !expired && !c.revokedAt;
        const count = c.items.filter(i => byId.get(i.listingId)?.available).length;
        const photos = c.items.map(i => byId.get(i.listingId)).filter(p => p?.cover).slice(0, 3);
        return <li key={c.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-white p-3">
          <div className="relative flex h-32 gap-1 overflow-hidden rounded-lg bg-primary-subtle">
            {photos.map((p, index) => p && <div key={p.id} className={index === 0 ? "relative flex-[2]" : "relative flex-1"}>
              <Image fill unoptimized alt="" className="object-cover" src={"/api/broker/listings/" + p.id + "/images/" + p.cover} />
            </div>)}
            <span className={"absolute start-2 top-2 rounded-full bg-white px-3 py-1 text-xs font-semibold " + (active ? "text-primary" : "text-muted")}>
              {c.revokedAt ? ar ? "ملغى" : "Revoked" : expired ? ar ? "منتهي" : "Expired" : ar ? "نشط" : "Active"}
            </span>
          </div>
          <div className="min-w-0 flex-1 space-y-1 px-1">
            <h3 className="text-lg font-semibold wrap-anywhere"><bdi>{collectionTitle(c.title, ar)}</bdi></h3>
            <p className="text-sm text-muted">{count}/{c.items.length} {ar ? "عقارات متاحة" : "properties available"}</p>
            {!c.revokedAt && <p className="text-xs text-muted">{expired ? (ar ? "انتهى" : "Expired") : (ar ? "ينتهي" : "Expires")} <bdi suppressHydrationWarning>{new Date(c.expiresAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}</bdi></p>}
            {order && <a className="text-sm text-primary hover:underline wrap-anywhere" href={"/broker/orders/" + order.id}>{order.title} · {order.client}</a>}
          </div>
          {active && <ShareActions key={locale + c.version} path={"/c/" + c.token} description={collectionTitle(c.title, ar)} expiresAt={c.expiresAt} />}
          <div className="flex flex-wrap items-center gap-2">
            {active && <a className={button} href={"/c/" + c.token} target="_blank" rel="noreferrer">{ar ? "فتح" : "Open"}</a>}
            {!readOnly && !c.revokedAt && <>
              <button disabled={busy} className={button} onClick={() => switchView(true, c)}>{ar ? "تعديل" : "Edit"}</button>
              <button disabled={busy} className={button + " flex-1"} onClick={() => submit("extend", c)}>{ar ? "تجديد" : "Renew"}</button>
              <button disabled={busy} className="min-h-11 px-2 text-sm text-red-700" onClick={() => submit("revoke", c)}>{ar ? "إلغاء الرابط" : "Revoke"}</button>
            </>}
          </div>
        </li>;
      })}
    </ul>
  </section>;

  const { items, visibility } = draft;
  const choices = properties.filter(p => p.available && !items.some(i => i.listingId === p.id) &&
    (p.title + " " + p.locationText).toLowerCase().includes(query.trim().toLowerCase()));
  function move(index: number, delta: number) {
    const next = [...items];
    const [item] = next.splice(index, 1);
    if (delta) next.splice(index + delta, 0, item);
    setDraft({ ...draft!, items: next });
  }
  function property(p: CollectionProperty) {
    return <span className="flex min-w-0 flex-1 items-center gap-3">
      {p.cover && <Image alt="" width={64} height={48} unoptimized src={"/api/broker/listings/" + p.id + "/images/" + p.cover} className="h-14 w-[76px] shrink-0 rounded-lg object-cover" />}
      <span className="min-w-0"><bdi className="block line-clamp-2 font-semibold wrap-anywhere">{p.title}</bdi>
        <span className="block truncate text-xs text-muted">{p.available ? p.locationText : ar ? "غير متاح · مخفي عن العميل" : "Unavailable · hidden from client"}</span></span>
    </span>;
  }
  const preview = "/broker/listings/collections/preview?data=" + encodeURIComponent(JSON.stringify({ ...draft, orderId: null }));
  return <section className="space-y-5">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-xl font-semibold">{editing ? edit : create}</h2>
      <button className={button} disabled={busy} onClick={() => switchView(false)}>{ar ? "إلغاء" : "Cancel"}</button>
    </div>
    <fieldset disabled={busy} className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,1fr)]">
      <div className="min-w-0 space-y-4">
      <div className="min-w-0 space-y-3 rounded-xl border border-line bg-white p-4">
        <h3 className="flex items-center justify-between text-base font-semibold">{ar ? "اختر العقارات" : "Choose properties"}
          <span className="rounded-full bg-primary-subtle px-3 py-1 text-sm text-primary" aria-live="polite">{items.length} / {collectionLimit}</span>
        </h3>
        <div className="relative"><Search className="absolute start-3 top-3 text-muted" size={18} />
        <input type="search" className={field + " ps-10"} value={query} onChange={e => setQuery(e.target.value)}
          aria-label={ar ? "بحث" : "Search"} placeholder={ar ? "البحث بالاسم أو الموقع" : "Search by name or location"} /></div>
        <div className="max-h-[min(34dvh,320px)] divide-y divide-line overflow-y-auto lg:max-h-96">
          {choices.map(p => <button key={p.id} className="flex w-full items-center gap-2 py-3 text-start hover:bg-primary-subtle disabled:opacity-50"
            disabled={items.length >= collectionLimit} onClick={() => setDraft({ ...draft, items: [...items, { listingId: p.id, overrides: {} }] })}>
            {property(p)}<span className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-primary-subtle px-2 text-sm font-semibold text-primary"><Plus size={15} />{ar ? "إضافة" : "Add"}</span>
          </button>)}
          {!choices.length && <p className="py-2 text-sm text-muted">{ar ? "لا توجد عقارات منشورة متاحة أخرى بالصور." : "No other matching published properties with photos."}</p>}
        </div>
      </div>
      {!!items.length && <ol id="collection-selection" className="min-w-0 scroll-mt-24 divide-y divide-line rounded-xl border border-line bg-white px-4">
        <li className="flex min-h-12 items-center gap-2 font-semibold text-primary"><Check size={17} />{ar ? "العقارات المختارة" : "Selected properties"} ({items.length})</li>
        {items.map((item, index) => <li key={item.listingId} className="py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-auto basis-48 items-center gap-2">{index + 1}. {property(byId.get(item.listingId)!)}</div>
            <div className="flex">
              {[{ delta: -1, Icon: ArrowUp, name: ar ? "لأعلى" : "Move up" }, { delta: 1, Icon: ArrowDown, name: ar ? "لأسفل" : "Move down" },
                { delta: 0, Icon: X, name: ar ? "إزالة" : "Remove" }].map(({ delta, Icon, name }) =>
                <button key={delta} title={name} aria-label={name} className="grid size-11 place-items-center rounded-lg hover:bg-primary-subtle disabled:opacity-25"
                  disabled={index + delta < 0 || index + delta >= items.length} onClick={() => move(index, delta)}><Icon size={17} /></button>)}
            </div>
          </div>
          <details className="text-sm"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-primary"><ChevronDown size={16} />{ar ? "خصوصية العقار" : "Property visibility"} · {Object.keys(item.overrides).length ? ar ? "مخصص" : "Custom" : ar ? "افتراضي" : "Default"}</summary>
            <div className="grid gap-3 sm:grid-cols-3">{visibilityKeys.map(k => <label key={k}>{labels[k]}
              <select className={field} value={String(item.overrides[k] ?? "")} onChange={e => {
                const overrides = { ...item.overrides };
                if (!e.target.value) delete overrides[k]; else overrides[k] = e.target.value === "true";
                setDraft({ ...draft, items: items.map(i => i === item ? { ...i, overrides } : i) });
              }}>
                <option value="">{ar ? "افتراضي" : "Default"} ({visibility[k] ? ar ? "ظاهر" : "shown" : ar ? "مخفي" : "hidden"})</option>
                <option value="true">{ar ? "إظهار" : "Show"}</option><option value="false">{ar ? "إخفاء" : "Hide"}</option>
              </select></label>)}</div>
          </details>
        </li>)}
      </ol>}
      </div>
      <div className="min-w-0 space-y-4 rounded-xl border border-line bg-white p-4 text-sm lg:sticky lg:top-24 lg:self-start">
        <h3 className="text-base font-semibold">{ar ? "إعدادات الرابط" : "Link settings"}</h3>
        <label className="block">{ar ? "عنوان للعميل (اختياري)" : "Client-facing title (optional)"}
          <input className={field} value={draft.title} maxLength={120} placeholder={collectionTitle("", ar)} onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
        <label className="block">{ar ? "طلب العميل (خاص)" : "Client request (private)"}
          <select className={field} value={draft.orderId ?? ""} onChange={e => setDraft({ ...draft, orderId: e.target.value || null })}>
            <option value="">{ar ? "بدون ربط" : "Not linked"}</option>
            {orders.map(o => <option key={o.id} value={o.id}>{o.title} · {o.client}</option>)}
          </select></label>
        {!editing && <label className="block">{ar ? "مدة الرابط" : "Link duration"}
          <select className={field} value={hours} onChange={e => setHours(Number(e.target.value))}>
            <option value={1}>{ar ? "ساعة" : "1 hour"}</option><option value={24}>{ar ? "يوم" : "1 day"}</option><option value={168}>{ar ? "٧ أيام" : "7 days"}</option>
          </select></label>}
        <fieldset className="min-w-0"><legend className="mb-2 w-full border-t border-line pt-4 font-semibold">{ar ? "الخصوصية الافتراضية" : "Default visibility"}</legend>
          {visibilityKeys.map(k => <label key={k} className="flex min-h-11 cursor-pointer flex-row-reverse items-center justify-between gap-2">
            <input type="checkbox" className="h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-gray-300 p-1 transition-colors before:block before:size-4 before:rounded-full before:bg-white before:transition-transform checked:bg-primary checked:before:translate-x-5 rtl:checked:before:-translate-x-5" checked={visibility[k]} onChange={e => setDraft({ ...draft, visibility: { ...visibility, [k]: e.target.checked } })} />{labels[k]}</label>)}
        </fieldset>
      </div>

    </fieldset>
    <div className="sticky bottom-[calc(72px+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-line bg-white p-2 shadow-sm lg:bottom-3">
      {alert}
      <button type="button" disabled={!items.length} onClick={() => document.getElementById("collection-selection")?.scrollIntoView()} aria-label={ar ? "مراجعة العقارات المختارة" : "Review selected properties"} aria-live="polite" className="me-auto min-h-11 px-1 text-sm font-semibold text-primary enabled:underline underline-offset-4">{items.length}/{collectionLimit} <span className="hidden sm:inline">{ar ? "عقارات مختارة" : "selected"}</span></button>
      {!!items.length && <a className={button + " gap-1"} href={preview} target="_blank" rel="noreferrer"><Eye className="hidden sm:block" size={16} />{ar ? "معاينة" : "Preview"}</a>}
      <button className={primary} disabled={busy || !items.length} onClick={() => submit(editing ? "edit" : "create", editing)}>
        {busy ? "…" : editing ? ar ? "حفظ التعديلات" : "Save changes" : ar ? "إنشاء رابط" : "Create link"}</button>
    </div>
  </section>;
}
