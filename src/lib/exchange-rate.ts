import { db } from "./db";
import { AdminActionError, isSuperAdmin } from "./admin-service";

export function exchangeRate() {
  const row = db.prepare("SELECT syp_per_usd AS rate, updated_at AS updatedAt FROM exchange_rate WHERE id = 1").get();
  return row ? { rate: Number(row.rate), updatedAt: String(row.updatedAt) } : null;
}

export function setExchangeRate(actor: string, rate: unknown) {
  if (!isSuperAdmin(actor)) throw new AdminActionError("Admin access required.", 403);
  if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0 || rate > 1e9) {
    throw new AdminActionError("Invalid exchange rate.", 400);
  }
  db.prepare(`INSERT INTO exchange_rate (id, syp_per_usd, updated_by) VALUES (1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET syp_per_usd = excluded.syp_per_usd, updated_by = excluded.updated_by,
    updated_at = CURRENT_TIMESTAMP`).run(rate, actor);
}
