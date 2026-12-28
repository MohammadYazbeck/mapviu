import { auth } from "@/lib/auth";
import { duplicateListing, ListingError } from "@/lib/listing-service";

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response(null, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.phone !== "string" || body.phone.length > 40 || typeof body.key !== "string" ||
    body.key.length > 256 || typeof body.except !== "string") return new Response(null, { status: 400 });
  try {
    return Response.json(duplicateListing(session.user.id, body.phone, body.key, body.except),
      { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ListingError) return new Response(null, { status: error.status });
    throw error;
  }
}
