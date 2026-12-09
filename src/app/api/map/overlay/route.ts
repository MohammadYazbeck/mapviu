import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin-service";
import { getMapOverlayTransform, saveMapOverlayTransform } from "@/lib/map-overlay";

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  return Response.json(getMapOverlayTransform(), { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  if (!isSuperAdmin(session.user.id)) return Response.json({ error: "Admin access required." }, { status: 403 });
  try {
    return Response.json(saveMapOverlayTransform(session.user.id, await request.json()), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof RangeError || error instanceof SyntaxError) {
      return Response.json({ error: "Invalid overlay transform." }, { status: 400 });
    }
    throw error;
  }
}
