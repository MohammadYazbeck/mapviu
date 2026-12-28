import { collectionImage } from "@/lib/collection-service";

export async function GET(_request: Request, context: {
  params: Promise<{ token: string; listingId: string; imageId: string }>;
}) {
  const { token, listingId, imageId } = await context.params;
  const bytes = await collectionImage(token, listingId, imageId);
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!bytes) return new Response(null, { status: 404, headers });
  return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "image/webp" } });
}
