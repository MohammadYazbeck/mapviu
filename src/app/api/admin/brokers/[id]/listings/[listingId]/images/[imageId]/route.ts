import { auth } from "@/lib/auth";
import { AdminActionError, getAdminListingImageKey } from "@/lib/admin-service";
import { readStoredImage } from "@/lib/image-service";

export async function GET(request: Request, context: RouteContext<"/api/admin/brokers/[id]/listings/[listingId]/images/[imageId]">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response(null, { status: 401 });
  const { id, listingId, imageId } = await context.params;
  try {
    const key = getAdminListingImageKey(session.user.id, id, listingId, imageId);
    const bytes = await readStoredImage(key);
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    if (error instanceof AdminActionError) return new Response(null, { status: error.status });
    throw error;
  }
}
