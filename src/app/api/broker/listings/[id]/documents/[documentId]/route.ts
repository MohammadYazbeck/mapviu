import { auth } from "@/lib/auth";
import { ListingDocumentError, readListingDocument, removeListingDocument } from "@/lib/listing-document-service";
import { ListingError } from "@/lib/listing-service";

function documentError(error: unknown): Response {
  if (error instanceof ListingDocumentError || error instanceof ListingError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  throw error;
}

export async function GET(request: Request, context: RouteContext<"/api/broker/listings/[id]/documents/[documentId]">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  const { id, documentId } = await context.params;
  try {
    const { bytes, mimeType, extension } = await readListingDocument(session.user.id, id, documentId);
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": mimeType,
      "Content-Disposition": `attachment; filename="document-${documentId}.${extension}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) { return documentError(error); }
}

export async function DELETE(request: Request, context: RouteContext<"/api/broker/listings/[id]/documents/[documentId]">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  const { id, documentId } = await context.params;
  try {
    await removeListingDocument(session.user.id, id, documentId);
    return new Response(null, { status: 204 });
  } catch (error) { return documentError(error); }
}
