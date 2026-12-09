type MxnInput = string | number | null | undefined | { toString(): string };

export const fmtMXN = (v: MxnInput) =>
  `$${Number(v ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
