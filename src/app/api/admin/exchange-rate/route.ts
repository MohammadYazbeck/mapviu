import { auth } from "@/lib/auth";
import { AdminActionError } from "@/lib/admin-service";
import { setExchangeRate } from "@/lib/exchange-rate";

export async function PUT(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response(null, { status: 401 });
  const body = await request.json().catch(() => null);
  try {
    setExchangeRate(session.user.id, body?.rate);
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof AdminActionError) return new Response(null, { status: error.status });
    throw error;
  }
}
