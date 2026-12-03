import { auth } from "@/lib/auth";
import { FormBodyError, readBoundedFormData } from "@/lib/bounded-form-data";
import { ListingDocumentError, addListingDocument, listListingDocuments } from "@/lib/listing-document-service";
import { ListingError } from "@/lib/listing-service";

function documentError(error: unknown): Response {
  if (error instanceof ListingDocumentError || error instanceof ListingError || error instanceof FormBodyError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  throw error;
}

export async function GET(request: Request, context: RouteContext<"/api/broker/listings/[id]/documents">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await context.params;
  try {
    return Response.json(listListingDocuments(session.user.id, id), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return documentError(error); }
}

export async function POST(request: Request, context: RouteContext<"/api/broker/listings/[id]/documents">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  try {
    const form = await readBoundedFormData(request, 11 * 1024 * 1024);
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "Choose a document." }, { status: 400 });
    const { id } = await context.params;
    return Response.json(await addListingDocument(session.user.id, id, String(form.get("name") ?? ""), file), { status: 201 });
  } catch (error) { return documentError(error); }
}
