import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { parseCollection, previewCollection } from "@/lib/collection-service";
import { ShareError } from "@/lib/share-service";
import { ClientCollection } from "@/components/client-collection";

export default async function CollectionPreview({ searchParams }: {
  searchParams: Promise<{ data?: string; property?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const { data, property } = await searchParams;
  if (!data || typeof data !== "string" || data.length > 3000) notFound();
  let collection;
  try {
    const draft = parseCollection(JSON.parse(data));
    collection = await previewCollection(session.user.id, draft);
  } catch (error) {
    if (error instanceof ShareError || error instanceof SyntaxError) notFound();
    throw error;
  }
  return <ClientCollection preview collection={collection} selected={property}
    base={`/broker/listings/collections/preview?data=${encodeURIComponent(data)}`} />;
}
