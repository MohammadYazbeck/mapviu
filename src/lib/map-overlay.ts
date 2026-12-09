import { db } from "@/lib/db";
import { isSuperAdmin } from "@/lib/admin-service";
import { DEFAULT_OVERLAY_TRANSFORM, type OverlayTransform } from "@/components/map/types";

type OverlayRow = { lat: number; lng: number; rotation_deg: number; scale: number };

export function getMapOverlayTransform(): OverlayTransform {
  const row = db.prepare("SELECT lat, lng, rotation_deg, scale FROM map_overlay_settings WHERE id = 1").get() as OverlayRow | undefined;
  if (!row) return DEFAULT_OVERLAY_TRANSFORM;
  return { lat: row.lat, lng: row.lng, rotationDeg: row.rotation_deg, scale: row.scale };
}

export function saveMapOverlayTransform(actorUserId: string, value: unknown): OverlayTransform {
  if (!isSuperAdmin(actorUserId)) throw new Error("Admin access required.");
  if (!value || typeof value !== "object") throw new RangeError("Invalid overlay transform.");
  const transform = value as Record<string, unknown>;
  const { lat, lng, rotationDeg, scale } = transform;
  if ([lat, lng, rotationDeg, scale].some((item) => typeof item !== "number" || !Number.isFinite(item)) ||
      Math.abs(lat as number) > 1 || Math.abs(lng as number) > 1 ||
      Math.abs(rotationDeg as number) > 3600 || (scale as number) < 0.8 || (scale as number) > 1.2) {
    throw new RangeError("Invalid overlay transform.");
  }
  db.prepare(`UPDATE map_overlay_settings SET lat = ?, lng = ?, rotation_deg = ?, scale = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1`)
    .run(lat as number, lng as number, rotationDeg as number, scale as number);
  return getMapOverlayTransform();
}
