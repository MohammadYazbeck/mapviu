import { Plus } from "lucide-react";
import Link from "next/link";

export function ListingTabs({ ar, collections = false, create = false }: { ar: boolean; collections?: boolean; create?: boolean }) {
  const root = "/broker/listings";
  return <nav className="my-5 flex flex-wrap items-center gap-2 text-sm font-semibold">
    {[ar ? "العقارات" : "Properties", ar ? "المجموعات" : "Collections"].map((label, index) =>
      <Link key={label} href={index ? root + "/collections" : root} aria-current={collections === Boolean(index) ? "page" : undefined}
        className="flex min-h-11 flex-1 items-center justify-center rounded-lg border border-line bg-white px-4 text-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary-subtle aria-[current=page]:text-primary sm:flex-none">{label}</Link>)}
    {create && <Link className="ui-button ms-auto w-full sm:w-auto" href={root + "/collections?new=1"}>
      <Plus size={17} />{ar ? "مجموعة جديدة للمشاركة" : "New share collection"}</Link>}
  </nav>;
}
