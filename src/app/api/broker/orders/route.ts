import { auth } from "@/lib/auth";
import { createOrder, listOrdersForUser, OrderError } from "@/lib/order-service";

const noStore = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401, headers: noStore });
  const url = new URL(request.url);
  try {
    return Response.json(listOrdersForUser(session.user.id, url.searchParams.get("q") ?? "", Number(url.searchParams.get("page") ?? "1")), { headers: noStore });
  } catch (error) {
    if (error instanceof OrderError) return Response.json({ error: error.message }, { status: error.status, headers: noStore });
    throw error;
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401, headers: noStore });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid request body." }, { status: 400, headers: noStore }); }
  try {
    return Response.json(createOrder(session.user.id, body), { status: 201, headers: noStore });
  } catch (error) {
    if (error instanceof OrderError) return Response.json({ error: error.message }, { status: error.status, headers: noStore });
    throw error;
  }
}
