/**
 * NextAuth solo deja regresar un texto cuando el login no se completa: aquí viaja el
 * segundo paso ("registra tu app", "escribe tu código"). Sin imports: lo usan servidor y navegador.
 */
export type FactorMessage =
  | { status: "setup"; secret: string; uri: string; backupCodes: string[]; setupToken: string; message?: string }
  | { status: "code" }
  | { status: "error"; message: string };

const PREFIX = "2FA:";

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
