export const propertyTypes = {
  apartment: "Apartment", house: "House / villa", land: "Land", shop: "Shop",
  office: "Office", building: "Building", warehouse: "Warehouse", other: "Other",
};
export const orderStatuses = { open: "Open", fulfilled: "Fulfilled", closed: "Closed" };

export type OrderPreferences = {
  intent: "buy" | "rent";
  propertyType: string;
  location: string;
  minArea: number | null;
  maxArea: number | null;
  minBudget: number | null;
  maxBudget: number | null;
  currency: "SYP" | "USD";
  rentTermMonths: number;
};
