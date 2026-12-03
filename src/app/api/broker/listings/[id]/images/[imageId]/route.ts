import { auth } from "@/lib/auth";
import { ImageError, readListingImage, removeListingImage } from "@/lib/image-service";
import { ListingError } from "@/lib/listing-service";

export async function GET(request: Request, context: RouteContext<"/api/broker/listings/[id]/images/[imageId]">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  const { id, imageId } = await context.params;
  try {
    const bytes = await readListingImage(session.user.id, id, imageId);
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) {
    if (error instanceof ImageError || error instanceof ListingError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

export async function DELETE(request: Request, context: RouteContext<"/api/broker/listings/[id]/images/[imageId]">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  const { id, imageId } = await context.params;
  try {
    await removeListingImage(session.user.id, id, imageId);
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof ImageError || error instanceof ListingError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
