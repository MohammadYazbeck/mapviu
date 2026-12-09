import Link from "next/link";

export type WorkspaceMetric = {
  label: string;
  value: number;
  accent?: "green" | "orange";
  href?: string;
};

export function WorkspaceMetrics({ items, locale }: { items: WorkspaceMetric[]; locale: "ar" | "en" }) {
  const numberLocale = locale === "ar" ? "ar-SY" : "en-US";
  return <div className="workspace-metrics">
    {items.map((item) => {
      const content = <>
        <span className="workspace-metric-label">{item.label}</span>
        <span className="workspace-metric-value">{item.value.toLocaleString(numberLocale)}</span>
      </>;
      return item.href ? <Link key={item.label} href={item.href} className="workspace-metric workspace-metric-link" data-accent={item.accent}>
        {content}
      </Link> : <div key={item.label} className="workspace-metric" data-accent={item.accent}>{content}</div>;
    })}
  </div>;
}
