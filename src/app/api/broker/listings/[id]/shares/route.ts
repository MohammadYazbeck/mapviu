import { auth } from "@/lib/auth";
import { ListingError } from "@/lib/listing-service";
import { ShareError, createShareLink, listShareLinksForUser } from "@/lib/share-service";

export async function GET(request: Request, context: RouteContext<"/api/broker/listings/[id]/shares">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await context.params;
  try {
    return Response.json(listShareLinksForUser(session.user.id, id), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ShareError || error instanceof ListingError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

export async function POST(request: Request, context: RouteContext<"/api/broker/listings/[id]/shares">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || !("hours" in body) || typeof body.hours !== "number" ||
    !("showPrice" in body) || typeof body.showPrice !== "boolean" ||
    !("showContact" in body) || typeof body.showContact !== "boolean" ||
    ("showLocation" in body && typeof body.showLocation !== "boolean")) {
    return Response.json({ error: "Invalid share settings." }, { status: 400 });
  }
  const { id } = await context.params;
  try {
    const showLocation = !("showLocation" in body) || body.showLocation === true;
    return Response.json(createShareLink(session.user.id, id, body.hours, body.showPrice, body.showContact, showLocation), { status: 201 });
  } catch (error) {
    if (error instanceof ShareError || error instanceof ListingError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
