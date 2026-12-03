import { auth } from "@/lib/auth";
import { ListingError, createListing, listListingsForUser, type ListingStatus } from "@/lib/listing-service";

const statuses = new Set(["available", "sold", "rented", "archived"]);

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  const url = new URL(request.url);
  const rawStatus = url.searchParams.get("status") ?? "all";
  if (rawStatus !== "all" && !statuses.has(rawStatus)) {
    return Response.json({ error: "Invalid status filter." }, { status: 400 });
  }
  try {
    return Response.json(listListingsForUser(
      session.user.id, url.searchParams.get("q") ?? "", rawStatus as ListingStatus | "all",
      Number(url.searchParams.get("page") ?? "1"),
    ), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ListingError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  try {
    return Response.json(createListing(session.user.id, body), { status: 201 });
  } catch (error) {
    if (error instanceof ListingError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
