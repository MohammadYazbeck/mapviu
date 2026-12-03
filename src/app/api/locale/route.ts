import { cookies } from "next/headers";

export async function POST(request: Request) {
  let value: unknown;
  try { value = await request.json(); }
  catch { return Response.json({ error: "Invalid request." }, { status: 400 }); }
  if (!value || typeof value !== "object" || !("locale" in value) ||
    (value.locale !== "ar" && value.locale !== "en")) {
    return Response.json({ error: "Invalid language." }, { status: 400 });
  }
  (await cookies()).set("mapviu_locale", value.locale, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 365 * 24 * 60 * 60,
    secure: process.env.NODE_ENV === "production",
  });
  return Response.json({ locale: value.locale });
}
