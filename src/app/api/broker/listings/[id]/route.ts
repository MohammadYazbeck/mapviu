import { auth } from "@/lib/auth";
import { ListingError, getListingForUser, updateListing } from "@/lib/listing-service";

export async function GET(request: Request, context: RouteContext<"/api/broker/listings/[id]">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await context.params;
  try {
    const listing = getListingForUser(session.user.id, id);
    if (!listing) return Response.json({ error: "Listing not found." }, { status: 404 });
    return Response.json(listing, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ListingError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}

export async function PATCH(request: Request, context: RouteContext<"/api/broker/listings/[id]">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || !("expectedVersion" in body) ||
    typeof body.expectedVersion !== "number" || !Number.isInteger(body.expectedVersion) || body.expectedVersion < 1) {
    return Response.json({ error: "Invalid listing version." }, { status: 400 });
  }
  const { id } = await context.params;
  try {
    return Response.json(updateListing(session.user.id, id, body.expectedVersion, body));
  } catch (error) {
    if (error instanceof ListingError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
