import { auth } from "@/lib/auth";
import { AdminActionError, changeOrganizationStatus, isSuperAdmin, type OrganizationStatus } from "@/lib/admin-service";

const statuses = new Set(["pending", "active", "suspended", "banned"]);

export async function POST(request: Request, context: RouteContext<"/api/admin/organizations/[id]/status">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  if (!isSuperAdmin(session.user.id)) return Response.json({ error: "Admin access required." }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" ||
    !("expectedStatus" in body) || typeof body.expectedStatus !== "string" || !statuses.has(body.expectedStatus) ||
    !("nextStatus" in body) || typeof body.nextStatus !== "string" || !statuses.has(body.nextStatus) ||
    !("reason" in body) || typeof body.reason !== "string") {
    return Response.json({ error: "Invalid status request." }, { status: 400 });
  }
  const { id } = await context.params;
  try {
    const result = changeOrganizationStatus(
      session.user.id, id, body.expectedStatus as OrganizationStatus,
      body.nextStatus as OrganizationStatus, body.reason,
    );
    return Response.json(result);
  } catch (error) {
    if (error instanceof AdminActionError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
