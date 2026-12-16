/** Celular mexicano a +52XXXXXXXXXX; null si no lo es. Solo México: evita fraude con SMS caros al extranjero. */
export function normalizeMxPhone(raw: string | null | undefined): string | null {
  let d = (raw ?? "").replace(/[\s().-]/g, "");
  if (d.startsWith("+")) {
    if (!d.startsWith("+52")) return null;
    d = d.slice(3);
  } else if (d.length > 10 && d.startsWith("52")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1); // formato viejo +52 1
  return /^[2-9]\d{9}$/.test(d) ? `+52${d}` : null;
}
