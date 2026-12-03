import { auth } from "@/lib/auth";
import { BrokerProfileError, getBrokerProfile, saveBrokerProfile } from "@/lib/broker-profile";

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  try { return Response.json(getBrokerProfile(session.user.id), { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) {
    if (error instanceof BrokerProfileError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}

export async function PUT(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  try { return Response.json(saveBrokerProfile(session.user.id, await request.json())); }
  catch (error) {
    if (error instanceof SyntaxError) return Response.json({ error: "Invalid request body." }, { status: 400 });
    if (error instanceof BrokerProfileError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
