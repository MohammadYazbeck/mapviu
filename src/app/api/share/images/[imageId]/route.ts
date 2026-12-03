import { readSharedImage } from "@/lib/share-service";

export async function GET(request: Request, context: RouteContext<"/api/share/images/[imageId]">) {
  const { imageId } = await context.params;
  const grant = new URL(request.url).searchParams.get("grant") ?? "";
  const bytes = await readSharedImage(grant, imageId);
  if (!bytes) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": "image/webp", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
  } });
}
