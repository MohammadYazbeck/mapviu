import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  if (request.method === "HEAD" || request.headers.has("next-router-prefetch") ||
    request.headers.get("purpose") === "prefetch") {
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.next();
}

export const config = { matcher: "/s/:token" };
