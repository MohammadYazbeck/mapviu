import { betterAuth } from "better-auth";
import { db } from "@/lib/db";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { loginPhone } from "@/lib/login-phone";

export const auth = betterAuth({
  database: db,
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  emailAndPassword: { enabled: true, revokeSessionsOnPasswordReset: true },
  verification: { storeIdentifier: "hashed" },
  user: { additionalFields: {
    loginPhone: { type: "string", required: false, input: false },
  } },
  hooks: {
    before: createAuthMiddleware(async ctx => {
      if (ctx.path === "/sign-up/email" && ctx.request) {
        const phone = loginPhone(ctx.body.phone);
        if (!phone || db.prepare("SELECT 1 FROM user WHERE loginPhone = ?").get(phone)) {
          throw new APIError("BAD_REQUEST", { code: "PHONE_UNAVAILABLE", message: "Invalid or unavailable phone number." });
        }
      }
      if (ctx.path !== "/sign-in/email" || typeof ctx.body.email !== "string" || ctx.body.email.includes("@")) return;
      const phone = loginPhone(ctx.body.email);
      const row = phone ? db.prepare(`
        SELECT email FROM user WHERE loginPhone = ?
        AND NOT EXISTS (SELECT 1 FROM platform_roles WHERE user_id = user.id AND role = 'super_admin')
      `).get(phone) : undefined;
      // Unknown numbers still go through Better Auth's normal password timing and rate limits.
      ctx.body.email = row?.email ?? crypto.randomUUID() + "@unknown.invalid";
    }),
  },
  databaseHooks: { user: { create: {
    before: async (user, ctx) => {
      const phone = loginPhone(ctx?.body?.phone);
      return { data: phone ? { ...user, loginPhone: phone } : user };
    },
  } } },
  rateLimit: { enabled: true },
});
