import { Plus } from "lucide-react";
import Link from "next/link";

export function ListingTabs({ ar, collections = false, create = false }: { ar: boolean; collections?: boolean; create?: boolean }) {
  const root = "/broker/listings";
  return <nav aria-label={ar ? "العقارات والمجموعات" : "Properties and collections"} className="listing-tabs">
    {[ar ? "العقارات" : "Properties", ar ? "المجموعات" : "Collections"].map((label, index) =>
      <Link key={label} href={index ? root + "/collections" : root} aria-current={collections === Boolean(index) ? "page" : undefined}
        className="listing-tab">{label}</Link>)}
    {create && <Link className="ui-button ui-button--secondary ms-auto" href={root + "/collections?new=1"}>
      <Plus size={17} />{ar ? "مجموعة جديدة للمشاركة" : "New share collection"}</Link>}
  </nav>;
}
