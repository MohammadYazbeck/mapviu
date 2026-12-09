import { auth } from "@/lib/auth";
import { AdminActionError, isSuperAdmin } from "@/lib/admin-service";
import { BrokerPhotoError, readAdminBrokerPhoto, removeAdminBrokerPhoto, replaceAdminBrokerPhoto } from "@/lib/broker-profile-photo";
import { FormBodyError, readBoundedFormData } from "@/lib/bounded-form-data";

function photoError(error: unknown): Response {
  if (error instanceof AdminActionError || error instanceof BrokerPhotoError || error instanceof FormBodyError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  throw error;
}

async function adminId(request: Request, context: RouteContext<"/api/admin/organizations/[id]/photo">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return { error: Response.json({ error: "Sign in required." }, { status: 401 }) };
  if (!isSuperAdmin(session.user.id)) return { error: Response.json({ error: "Admin access required." }, { status: 403 }) };
  const { id } = await context.params;
  return { actorUserId: session.user.id, organizationId: id };
}

export async function GET(request: Request, context: RouteContext<"/api/admin/organizations/[id]/photo">) {
  const access = await adminId(request, context);
  if (access.error) return access.error;
  try {
    const bytes = await readAdminBrokerPhoto(access.actorUserId, access.organizationId);
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) { return photoError(error); }
}

export async function POST(request: Request, context: RouteContext<"/api/admin/organizations/[id]/photo">) {
  const access = await adminId(request, context);
  if (access.error) return access.error;
  try {
    const form = await readBoundedFormData(request, 6 * 1024 * 1024);
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "Choose a photo." }, { status: 400 });
    return Response.json(await replaceAdminBrokerPhoto(access.actorUserId, access.organizationId, file), { status: 201 });
  } catch (error) { return photoError(error); }
}

export async function DELETE(request: Request, context: RouteContext<"/api/admin/organizations/[id]/photo">) {
  const access = await adminId(request, context);
  if (access.error) return access.error;
  try {
    await removeAdminBrokerPhoto(access.actorUserId, access.organizationId);
    return new Response(null, { status: 204 });
  } catch (error) { return photoError(error); }
}
