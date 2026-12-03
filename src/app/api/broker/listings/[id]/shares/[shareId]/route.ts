import { auth } from "@/lib/auth";
import { ListingError } from "@/lib/listing-service";
import { ShareError, revokeShareLink } from "@/lib/share-service";

export async function DELETE(request: Request, context: RouteContext<"/api/broker/listings/[id]/shares/[shareId]">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  const { id, shareId } = await context.params;
  try {
    revokeShareLink(session.user.id, id, shareId);
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof ShareError || error instanceof ListingError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
