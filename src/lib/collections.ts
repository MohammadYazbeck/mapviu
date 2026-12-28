export const collectionLimit = 10;
export const visibilityLabels = {
  showPrice: "Show price", showContact: "Show contact", showLocation: "Show exact location",
} as const;
export type VisibilityKey = keyof typeof visibilityLabels;
export const visibilityKeys = Object.keys(visibilityLabels) as VisibilityKey[];
export type Visibility = Record<VisibilityKey, boolean>;
export type CollectionItem = { listingId: string; overrides: Partial<Visibility> };
export type CollectionDraft = {
  title: string; orderId: string | null; visibility: Visibility; items: CollectionItem[];
};
export type PropertyCollection = CollectionDraft & {
  id: string; token: string; version: number; expiresAt: string; revokedAt: string | null;
};
export type CollectionProperty = {
  id: string; title: string; locationText: string; cover: string | null; available: number;
};
export type CollectionOrder = { id: string; title: string; client: string };

export function collectionTitle(title: string, ar: boolean) {
  return title || (ar ? "عقارات مختارة" : "Selected Properties");
}
