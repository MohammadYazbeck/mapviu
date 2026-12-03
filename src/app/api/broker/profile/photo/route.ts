import { auth } from "@/lib/auth";
import { BrokerPhotoError, readBrokerPhoto, removeBrokerPhoto, replaceBrokerPhoto } from "@/lib/broker-profile-photo";
import { FormBodyError, readBoundedFormData } from "@/lib/bounded-form-data";

function photoError(error: unknown): Response {
  if (error instanceof BrokerPhotoError || error instanceof FormBodyError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  throw error;
}

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  try {
    const bytes = await readBrokerPhoto(session.user.id);
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) { return photoError(error); }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  try {
    const form = await readBoundedFormData(request, 6 * 1024 * 1024);
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "Choose a photo." }, { status: 400 });
    return Response.json(await replaceBrokerPhoto(session.user.id, file), { status: 201 });
  } catch (error) { return photoError(error); }
}

export async function DELETE(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  try {
    await removeBrokerPhoto(session.user.id);
    return new Response(null, { status: 204 });
  } catch (error) { return photoError(error); }
}
