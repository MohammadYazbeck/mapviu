import { ClientCollection } from "@/components/client-collection";
import { publicCollection } from "@/lib/collection-service";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default async function CollectionPage({ params, searchParams }: {
  params: Promise<{ token: string }>; searchParams: Promise<{ property?: string }>;
}) {
  const { token } = await params;
  const { property } = await searchParams;
  return <ClientCollection collection={publicCollection(token, property)} selected={property} base={`/c/${encodeURIComponent(token)}`} />;
}
