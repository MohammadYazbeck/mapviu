"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";
import type { OrganizationStatus } from "@/lib/admin-service";

type Organization = {
  id: string;
  name: string;
  status: OrganizationStatus;
  createdAt: string;
  ownerName: string;
  ownerEmail: string;
  loginPhone: string | null;
  listingCount: number;
  subscriptionEndsAt: string | null;
  subscriptionExpired: boolean;
};

const filters = ["all", "pending", "active", "suspended", "banned"] as const;
type Filter = (typeof filters)[number];

export function AdminOrganizations({ organizations, initialFilter = "all" }: { organizations: Organization[]; initialFilter?: Filter }) {
  const { locale, t } = useLocale();
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase(locale);
  const visible = organizations.filter((organization) =>
    (filter === "all" || organization.status === filter) &&
    (!normalizedQuery || [organization.name, organization.ownerName, organization.ownerEmail, organization.loginPhone ?? ""]
      .some((value) => value.toLocaleLowerCase(locale).includes(normalizedQuery))));

  return <>
    <label className="mt-6 block max-w-md text-sm font-medium">{t("Search brokers")}
      <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
        className="mt-1.5 min-h-11 w-full rounded-md border border-[var(--ui-border)] bg-white px-3 text-sm outline-none focus:border-[var(--ui-primary)]" />
    </label>
    <div className="mt-4 grid grid-cols-3 gap-1 border-b border-[var(--ui-border)] pb-2 sm:flex sm:gap-1 sm:overflow-x-auto sm:pb-0" role="group" aria-label={t("Organization status")}>
      {filters.map((item) => <button key={item} type="button" aria-pressed={filter === item}
        onClick={() => setFilter(item)}
        className={`min-h-10 border-b-2 px-2 py-2 text-sm font-medium capitalize transition-colors sm:shrink-0 sm:px-3 sm:py-3 ${filter === item ? "border-[var(--ui-primary)] text-[var(--ui-primary-hover)]" : "border-transparent text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]"}`}>
        {t(item[0].toUpperCase() + item.slice(1))}
      </button>)}
    </div>
    {visible.length === 0 ? <p className="py-8 text-sm text-[var(--ui-text-secondary)]">{t("No brokers in this view.")}</p> :
      <ul className="mt-3 divide-y divide-[var(--ui-border)] border-y border-[var(--ui-border)] bg-white sm:mt-0">
        {visible.map((organization) => <li key={organization.id} className="px-4 py-4 sm:px-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{organization.name}</h3>
                <span className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${organization.status === "active" ? "bg-[var(--ui-primary-subtle)] text-[var(--ui-primary-hover)]" : organization.status === "pending" ? "bg-[var(--ui-accent-subtle)] text-[var(--ui-warning)]" : "bg-[var(--ui-border)] text-[var(--ui-text-secondary)]"}`}>
                  {t(organization.status[0].toUpperCase() + organization.status.slice(1))}
                </span>
              </div>
              <p className="mt-1 break-words text-sm text-[var(--ui-text-secondary)]">{organization.ownerName} | <bdi dir="ltr">{organization.loginPhone || organization.ownerEmail}</bdi></p>
              <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">{locale === "ar" ? "تاريخ الطلب" : "Requested"} {organization.createdAt} UTC | {organization.listingCount} {t("Listings")}</p>
              <Link href={`/admin/brokers/${organization.id}`} className="mt-2 inline-block text-sm font-medium text-[var(--ui-primary)] hover:underline">{t("Manage broker")}</Link>
              {organization.subscriptionEndsAt && <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">
                {locale === "ar" ? "الاشتراك حتى" : "Subscription until"} {new Date(organization.subscriptionEndsAt).toLocaleDateString(locale === "ar" ? "ar-SY" : "en-US")}
                {organization.subscriptionExpired ? locale === "ar" ? " (منتهي)" : " (expired)" : ""}
              </p>}
            </div>
            <OrganizationActions organization={organization} />
          </div>
        </li>)}
      </ul>}
  </>;
}

function OrganizationActions({ organization }: { organization: Organization }) {
  const { locale, t } = useLocale();
  const router = useRouter();
  const [selected, setSelected] = useState<OrganizationStatus | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [months, setMonths] = useState(1);

  const options: { status: OrganizationStatus; label: string }[] = organization.status === "pending"
    ? [{ status: "active", label: "Approve" }, { status: "banned", label: "Ban" }]
    : organization.status === "active"
      ? [{ status: "suspended", label: "Suspend" }, { status: "banned", label: "Ban" }]
      : organization.status === "suspended"
        ? [{ status: "active", label: "Reinstate" }, { status: "banned", label: "Ban" }]
        : [];

  async function apply(nextStatus: OrganizationStatus, suppliedReason: string) {
    if (!window.confirm(locale === "ar" ? `تغيير حالة ${organization.name}؟` : `Change ${organization.name} from ${organization.status} to ${nextStatus}?`)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/organizations/${encodeURIComponent(organization.id)}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedStatus: organization.status, nextStatus, reason: suppliedReason }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Status update failed.");
      setSelected(null);
      setReason("");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Status update failed.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selected) void apply(selected, reason);
  }

  async function extend() {
    if (!window.confirm(locale === "ar" ? `تمديد اشتراك ${organization.name} ${months} شهر؟` : `Extend ${organization.name}'s subscription by ${months} month${months === 1 ? "" : "s"}?`)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/organizations/${encodeURIComponent(organization.id)}/subscription`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ months }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not extend subscription.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not extend subscription.");
    } finally {
      setBusy(false);
    }
  }

  if (options.length === 0) return <span className="text-xs text-[var(--ui-text-secondary)]">{t("No actions")}</span>;
  return <div className="w-full shrink-0 sm:w-64">
      <div className="flex flex-wrap gap-2 sm:justify-end">
      {options.map((option) => <button key={option.status} type="button" disabled={busy}
        onClick={() => {
          setError("");
          if (option.status === "active") void apply(option.status, "");
          else setSelected(option.status);
        }}
        className={`min-h-11 rounded-md border px-4 py-2 text-sm font-medium transition-colors disabled:opacity-60 ${option.status === "active" ? "border-[var(--ui-primary)] bg-[var(--ui-primary)] text-white hover:bg-[var(--ui-primary-hover)]" : "border-[var(--ui-border)] bg-white text-[var(--ui-text)] hover:border-[var(--ui-primary)]"}`}>
        {t(option.label)}
      </button>)}
    </div>
    {selected && <form onSubmit={submit} className="mt-3 space-y-2">
      <label className="block text-xs font-medium">{locale === "ar" ? "سبب الإجراء" : `Reason for ${selected}`}
        <textarea required minLength={5} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} rows={2}
          className="mt-1 w-full resize-y rounded-md border border-[var(--ui-border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--ui-primary)]" />
      </label>
      <div className="flex gap-2">
        <button disabled={busy} className="min-h-11 rounded-md bg-[var(--ui-text)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{t("Confirm")}</button>
        <button type="button" onClick={() => { setSelected(null); setReason(""); }} className="min-h-11 px-3 text-sm text-[var(--ui-text-secondary)]">{t("Cancel")}</button>
      </div>
    </form>}
    {(organization.status === "active" || organization.status === "suspended") && <div className="mt-3 flex gap-2 sm:justify-end">
      <select aria-label="Subscription term" value={months} onChange={(event) => setMonths(Number(event.target.value))}
        className="min-h-11 min-w-0 rounded-md border border-[var(--ui-border)] bg-white px-2 py-2 text-sm">
        <option value={1}>1 {t("month")}</option><option value={3}>3 {t("months")}</option><option value={6}>6 {t("months")}</option><option value={12}>12 {t("months")}</option>
      </select>
      <button type="button" disabled={busy} onClick={() => void extend()}
        className="min-h-11 rounded-md border border-[var(--ui-primary)] px-4 py-2 text-sm font-medium text-[var(--ui-primary)] disabled:opacity-60">{t("Extend")}</button>
    </div>}
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    {busy && <p role="status" className="mt-2 text-sm text-[var(--ui-text-secondary)]">{t("Please wait...")}</p>}
  </div>;
}
