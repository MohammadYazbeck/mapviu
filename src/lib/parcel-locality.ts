export async function lookupParcelLocality(latitude: number, longitude: number, language: "ar" | "en", signal: AbortSignal): Promise<string | null> {
  const response = await fetch("/api/geocoding", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ latitude, longitude, language }),
    signal,
  });
  if (!response.ok) return null;
  const result = await response.json() as { locality?: unknown };
  return typeof result.locality === "string" ? result.locality : null;
}
