import { auth } from "@/lib/auth";
import { requestBrokerOrganization } from "@/lib/broker-access";

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || !("name" in body) || typeof body.name !== "string") {
    return Response.json({ error: "Organization name is required." }, { status: 400 });
  }
  try {
    requestBrokerOrganization(session.user.id, body.name);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to create request." }, { status: 400 });
  }
  return Response.json({ status: "pending" }, { status: 201 });
}
