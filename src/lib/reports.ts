export const categories = {
  map: ["Map issue", "مشكلة في الخريطة"],
  property: ["Property information", "معلومات العقار"],
  listing: ["Listing issue", "مشكلة في الإعلان"],
  account: ["Account issue", "مشكلة في الحساب"],
  technical: ["Technical problem", "مشكلة تقنية"],
  suggestion: ["Suggestion", "اقتراح"],
  other: ["Other", "أخرى"],
} as const;

export const reportStatuses = {
  pending: ["Pending", "قيد الانتظار"],
  resolved: ["Resolved", "تم الحل"],
  declined: ["Declined", "مرفوض"],
} as const;
export type ReportStatus = keyof typeof reportStatuses;
export const screenshotLimit = 5 * 1024 * 1024;
export const descriptionLimit = 4000;
