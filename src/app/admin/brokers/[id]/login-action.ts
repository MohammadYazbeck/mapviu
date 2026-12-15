"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { manageBrokerLogin } from "@/lib/broker-login";

export async function brokerLoginAction(id: string, form: FormData) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || form.get("verified") !== "on") return { ok: false };
  try {
    const token = await manageBrokerLogin(session.user.id, id, String(form.get("operation")), String(form.get("phone")));
    if (!token) revalidatePath("/admin/brokers/" + id);
    return { ok: true, token };
  } catch {
    return { ok: false };
  }
}
