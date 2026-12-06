import { readFileSync } from "node:fs";
import path from "node:path";
import { auth } from "@/lib/auth";

const allowedNames = new Set(["parcels_wgs84.geojson", "parcel-land-use.json"]);
const contents = new Map<string, Buffer>();

export async function GET(request: Request, context: { params: Promise<{ name: string }> }) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response(null, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  const { name } = await context.params;
  if (!allowedNames.has(name)) return new Response(null, { status: 404 });
  let content = contents.get(name);
  if (!content) {
    content = readFileSync(path.join(process.cwd(), "private", "data", name));
    contents.set(name, content);
  }
  return new Response(new Uint8Array(content), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" },
  });
}
