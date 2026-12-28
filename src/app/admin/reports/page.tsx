import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Paperclip } from "lucide-react";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin-service";
import { listReports } from "@/lib/report-service";
import { categories, reportStatuses, type ReportStatus } from "@/lib/reports";
import { getLocale } from "@/lib/locale-server";
import { t } from "@/lib/locale";
import { AdminHeader } from "@/components/admin-header";
import { ReportActions } from "@/components/report-actions";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  if (!isSuperAdmin(session.user.id)) notFound();
  const locale = await getLocale();
  const ar = locale === "ar";
  const params = await searchParams;
  const status: ReportStatus = params.status === "resolved" || params.status === "declined" ? params.status : "pending";
  const page = /^\d{1,6}$/.test(params.page ?? "") ? Math.max(1, Number(params.page)) : 1;
  const rows = listReports(session.user.id, status, page);
  const href = (n: number) => "/admin/reports?status=" + status + "&page=" + n;
  if (!rows.length && page > 1) redirect(href(1));

  return <div className="workspace-shell">
    <AdminHeader />
    <main className="workspace-main">
      <p className="workspace-kicker">{t(locale, "Platform administration")}</p>
      <h1 className="workspace-title">{t(locale, "Reports")}</h1>
      <nav className="my-5 flex flex-wrap gap-2" aria-label={ar ? "حالة البلاغ" : "Report status"}>
        {Object.entries(reportStatuses).map(([key, labels]) => <Link key={key} href={"/admin/reports?status=" + key}
          aria-current={status === key ? "page" : undefined}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-line bg-white px-2 text-sm font-medium aria-[current=page]:border-primary aria-[current=page]:bg-primary-subtle aria-[current=page]:text-primary sm:flex-none sm:px-5">
          {labels[ar ? 1 : 0]}
        </Link>)}
      </nav>
      {!rows.length ? <p className="workspace-empty">{ar ? "لا توجد بلاغات بهذه الحالة." : "No reports with this status."}</p> :
        <ul className="divide-y divide-line rounded-xl border border-line bg-white">
          {rows.slice(0, 20).map(row => <li key={row.id} className="grid items-start gap-4 p-4 wrap-anywhere lg:grid-cols-[minmax(190px,1fr)_minmax(0,2fr)_auto] lg:gap-8 lg:p-5">
            <div className="flex min-w-0 flex-col items-start gap-1">
              <Link href={"/admin/brokers/" + row.organizationId} className="font-semibold text-primary hover:underline"><bdi>{row.organization}</bdi></Link>
              {row.reporter !== row.organization && <bdi>{row.reporter}</bdi>}
              {row.phone && <a className="text-sm text-muted hover:underline" dir="ltr" href={"tel:" + row.phone}>{row.phone}</a>}
              {row.email && <a className="max-w-full text-sm text-muted hover:underline" dir="ltr" href={"mailto:" + row.email}>{row.email}</a>}
            </div>
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold">{categories[row.category][ar ? 1 : 0]}</h2>
                <time className="text-xs text-muted" dateTime={row.createdAt.replace(" ", "T") + "Z"}>
                  {new Date(row.createdAt.replace(" ", "T") + "Z").toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Damascus" })}
                </time>
              </div>
              <p dir="auto" className="whitespace-pre-wrap leading-6">{row.description}</p>
              {!!row.attached && <a href={"/api/admin/reports/" + row.id} target="_blank" rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-2 font-medium text-primary hover:underline"><Paperclip size={15} />
                {ar ? "عرض لقطة الشاشة" : "View screenshot"}</a>}
            </div>
            <ReportActions id={row.id} version={row.version} status={status} attached={!!row.attached} />
          </li>)}
        </ul>}
      {(page > 1 || rows.length > 20) && <nav className="mt-4 flex justify-between text-primary">
        {page > 1 && <Link href={href(page - 1)}>{t(locale, "Previous")}</Link>}
        {rows.length > 20 && <Link className="ms-auto" href={href(page + 1)}>{t(locale, "Next")}</Link>}
      </nav>}
    </main>
  </div>;
}
