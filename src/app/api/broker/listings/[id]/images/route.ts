import { auth } from "@/lib/auth";
import { FormBodyError, readBoundedFormData } from "@/lib/bounded-form-data";
import { ImageError, addListingImage, listListingImages } from "@/lib/image-service";
import { ListingError } from "@/lib/listing-service";

export async function GET(request: Request, context: RouteContext<"/api/broker/listings/[id]/images">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await context.params;
  try {
    return Response.json(listListingImages(session.user.id, id), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ImageError || error instanceof ListingError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

export async function POST(request: Request, context: RouteContext<"/api/broker/listings/[id]/images">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  let form: FormData;
  try {
    form = await readBoundedFormData(request, 6 * 1024 * 1024);
  } catch (error) {
    if (error instanceof FormBodyError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose a photo." }, { status: 400 });
  const { id } = await context.params;
  try {
    return Response.json(await addListingImage(session.user.id, id, file), { status: 201 });
  } catch (error) {
    if (error instanceof ImageError || error instanceof ListingError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
