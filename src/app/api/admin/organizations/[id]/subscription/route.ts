import { auth } from "@/lib/auth";
import { AdminActionError, extendSubscription, isSuperAdmin } from "@/lib/admin-service";

export async function POST(request: Request, context: RouteContext<"/api/admin/organizations/[id]/subscription">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  if (!isSuperAdmin(session.user.id)) return Response.json({ error: "Admin access required." }, { status: 403 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || !("months" in body) || typeof body.months !== "number") {
    return Response.json({ error: "Choose a subscription term." }, { status: 400 });
  }
  const { id } = await context.params;
  try {
    return Response.json(extendSubscription(session.user.id, id, body.months));
  } catch (error) {
    if (error instanceof AdminActionError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
