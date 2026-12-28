import { auth } from "@/lib/auth";
import { changeCollection } from "@/lib/collection-service";
import { ShareError } from "@/lib/share-service";

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  try {
    return Response.json(changeCollection(session.user.id, body), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ShareError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
