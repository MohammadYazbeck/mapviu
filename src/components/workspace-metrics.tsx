export type WorkspaceMetric = {
  label: string;
  value: number;
  accent?: "green" | "orange";
};

export function WorkspaceMetrics({ items, locale }: { items: WorkspaceMetric[]; locale: "ar" | "en" }) {
  const numberLocale = locale === "ar" ? "ar-SY" : "en-US";
  return <dl className="workspace-metrics">
    {items.map((item) => <div key={item.label} className="workspace-metric" data-accent={item.accent}>
      <dt className="workspace-metric-label">{item.label}</dt>
      <dd className="workspace-metric-value">{item.value.toLocaleString(numberLocale)}</dd>
    </div>)}
  </dl>;
}
