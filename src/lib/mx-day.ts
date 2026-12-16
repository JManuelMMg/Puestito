/** Inicio del día de hoy en México (UTC-6 fijo: sin horario de verano desde 2022), sin importar la hora del servidor. */
export function startOfTodayMx(now: Date = new Date()): Date {
  const mx = new Date(now.getTime() - 6 * 3600_000);
  mx.setUTCHours(0, 0, 0, 0);
  return new Date(mx.getTime() + 6 * 3600_000);
}
