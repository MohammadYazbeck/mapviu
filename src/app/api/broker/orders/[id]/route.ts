import { auth } from "@/lib/auth";
import { deleteOrder, getOrderForUser, OrderError, updateOrder } from "@/lib/order-service";

const noStore = { "Cache-Control": "private, no-store" };

export async function GET(request: Request, context: RouteContext<"/api/broker/orders/[id]">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401, headers: noStore });
  const { id } = await context.params;
  try {
    const order = getOrderForUser(session.user.id, id);
    return order ? Response.json(order, { headers: noStore }) : Response.json({ error: "Order not found." }, { status: 404, headers: noStore });
  } catch (error) {
    if (error instanceof OrderError) return Response.json({ error: error.message }, { status: error.status, headers: noStore });
    throw error;
  }
}

async function parseVersionedRequest(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    const parsed = body as Record<string, unknown>;
    return typeof parsed.expectedVersion === "number" && Number.isInteger(parsed.expectedVersion) && parsed.expectedVersion > 0 ? parsed : null;
  } catch { return null; }
}

export async function PATCH(request: Request, context: RouteContext<"/api/broker/orders/[id]">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401, headers: noStore });
  const body = await parseVersionedRequest(request);
  if (!body) return Response.json({ error: "Invalid order version." }, { status: 400, headers: noStore });
  const { id } = await context.params;
  try {
    return Response.json(updateOrder(session.user.id, id, body.expectedVersion as number, body), { headers: noStore });
  } catch (error) {
    if (error instanceof OrderError) return Response.json({ error: error.message }, { status: error.status, headers: noStore });
    throw error;
  }
}

export async function DELETE(request: Request, context: RouteContext<"/api/broker/orders/[id]">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401, headers: noStore });
  const body = await parseVersionedRequest(request);
  if (!body) return Response.json({ error: "Invalid order version." }, { status: 400, headers: noStore });
  const { id } = await context.params;
  try {
    deleteOrder(session.user.id, id, body.expectedVersion as number);
    return new Response(null, { status: 204, headers: noStore });
  } catch (error) {
    if (error instanceof OrderError) return Response.json({ error: error.message }, { status: error.status, headers: noStore });
    throw error;
  }
}
