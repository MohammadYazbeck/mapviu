import { auth } from "@/lib/auth";
import { ListingError, publishListing } from "@/lib/listing-service";

export async function POST(request: Request, context: RouteContext<"/api/broker/listings/[id]/publish">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); }
  catch { return Response.json({ error: "Invalid request body." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("expectedVersion" in body) ||
    typeof body.expectedVersion !== "number" || !Number.isInteger(body.expectedVersion) || body.expectedVersion < 1) {
    return Response.json({ error: "Invalid publication request." }, { status: 400 });
  }
  const { id } = await context.params;
  try { return Response.json(publishListing(session.user.id, id, body.expectedVersion)); }
  catch (error) {
    if (error instanceof ListingError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
