export function loginPhone(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 40) return null;
  const digits = value.trim().replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) & 15))
    .replace(/[\s()-]/g, "");
  const match = /^(?:(?:\+|00)?963|0)?(9\d{8})$/.exec(digits);
  return match ? "+963" + match[1] : null;
}
