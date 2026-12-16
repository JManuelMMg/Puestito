/**
 * NextAuth solo deja regresar un texto cuando el login no se completa: aquí viaja el
 * segundo paso ("te mandamos un código", "registra tu celular"). Sin imports: lo usan servidor y navegador.
 */
export type FactorMessage =
  | { status: "sent"; challengeId: string; hint: string }
  | { status: "phone"; message?: string }
  | { status: "error"; message: string; retryable?: boolean };

const PREFIX = "SMS:";

export const encodeFactor = (f: FactorMessage): string => PREFIX + JSON.stringify(f);

/** null si el error no es del segundo paso (contraseña incorrecta, bloqueo…). */
export function decodeFactor(error: string | null | undefined): FactorMessage | null {
  if (!error?.startsWith(PREFIX)) return null;
  try {
    return JSON.parse(error.slice(PREFIX.length)) as FactorMessage;
  } catch {
    return null;
  }
}
