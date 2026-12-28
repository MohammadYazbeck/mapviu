import { auth } from "@/lib/auth";
import { changeReportStatus, ReportError, reportScreenshot } from "@/lib/report-service";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response(null, { status: 401 });
  try {
    const bytes = await reportScreenshot(session.user.id, (await params).id);
    if (!bytes) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) {
    if (error instanceof ReportError) return new Response(null, { status: error.status });
    throw error;
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response(null, { status: 401 });
  const body = await request.json().catch(() => null);
  try {
    changeReportStatus(session.user.id, (await params).id, body?.version, body?.status);
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof ReportError) return new Response(null, { status: error.status });
    throw error;
  }
}
