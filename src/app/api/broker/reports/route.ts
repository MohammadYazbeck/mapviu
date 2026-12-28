import { auth } from "@/lib/auth";
import { FormBodyError, readBoundedFormData } from "@/lib/bounded-form-data";
import { screenshotLimit } from "@/lib/reports";
import { ReportError, submitReport } from "@/lib/report-service";

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response(null, { status: 401 });
  try {
    const form = await readBoundedFormData(request, screenshotLimit + 32768);
    await submitReport(session.user.id, form);
    return new Response(null, { status: 201 });
  } catch (error) {
    if (error instanceof ReportError || error instanceof FormBodyError) return new Response(null, { status: error.status });
    throw error;
  }
}
