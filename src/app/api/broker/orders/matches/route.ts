import { auth } from "@/lib/auth";
import { matchOrderProperties, OrderError } from "@/lib/order-service";

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  try {
    return Response.json(matchOrderProperties(session.user.id, body?.preferences, body?.page),
      { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof OrderError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
