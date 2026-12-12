/**
 * Protección del inicio de sesión (web y app móvil):
 * - Bloqueo por CUENTA: 5 fallos en 15 min bloquean ese correo, venga de la IP que venga
 *   (frena adivinar la contraseña de una persona rotando IPs).
 * - Bloqueo por IP: 20 fallos en 15 min bloquean esa IP para cualquier correo
 *   (frena probar listas de correos y contraseñas filtradas).
 * - Tiempo constante: si el correo no existe se compara contra un hash falso, así la
 *   respuesta tarda lo mismo y no revela qué correos están registrados.
 */
import bcrypt from "bcryptjs";
import { checkLoginAttempts, recordFailedAttempt, recordSuccessfulAttempt } from "@/lib/rate-limit";

const PER_ACCOUNT = 5;
const PER_IP = 20;
// Hash bcrypt de un valor aleatorio descartado: nunca coincide con ninguna contraseña.
const DUMMY_HASH = "$2b$12$k..wHF8114VNsU4CPpZB4O0lpeyaSURZhdqufb68YHR1/r.XrEGP6";

/** Devuelve los segundos que faltan si el intento está bloqueado; null si puede intentar. */
export async function loginBlockedFor(email: string, ip: string): Promise<number | null> {
  const [byAccount, byIp] = await Promise.all([
    checkLoginAttempts(`login-account:${email}`, PER_ACCOUNT),
    checkLoginAttempts(`login-ip:${ip}`, PER_IP),
  ]);
  const until = Math.max(byAccount.allowed ? 0 : byAccount.blockedUntil ?? 0, byIp.allowed ? 0 : byIp.blockedUntil ?? 0);
  return until > 0 ? Math.max(1, Math.ceil((until - Date.now()) / 1000)) : null;
}

export async function loginFailed(email: string, ip: string): Promise<void> {
  await Promise.all([recordFailedAttempt(`login-account:${email}`), recordFailedAttempt(`login-ip:${ip}`)]);
}

export async function loginSucceeded(email: string): Promise<void> {
  await recordSuccessfulAttempt(`login-account:${email}`);
}

/** Compara la contraseña en tiempo constante aunque el usuario no exista. */
export async function passwordMatches(password: string, hash: string | null | undefined): Promise<boolean> {
  const ok = await bcrypt.compare(password, hash ?? DUMMY_HASH);
  return Boolean(hash) && ok;
}

/** Costo de bcrypt para contraseñas nuevas (12 ≈ 4 veces más caro de romper que 10). */
export const PASSWORD_HASH_COST = 12;

// Contraseñas que aparecen primero en cualquier lista de ataques: se rechazan al crear cuenta.
const COMMON = new Set([
  "12345678", "123456789", "1234567890", "87654321", "11111111", "00000000", "12341234", "11223344",
  "password", "password1", "contraseña", "contrasena", "qwerty123", "qwertyui", "abc12345", "abcd1234",
  "iloveyou", "mexico123", "puestito", "puestito1", "puestito123", "mercado1", "mercado123", "admin123",
  "123qweasd", "1q2w3e4r", "asdf1234", "zxcvbnm1", "teamo123", "hola1234",
]);

/** Devuelve el motivo si la contraseña es demasiado débil; null si se acepta. */
export function weakPasswordReason(password: string, email?: string): string | null {
  const p = password.trim().toLowerCase();
  if (password.length < 8) return "Usa al menos 8 caracteres.";
  if (COMMON.has(p)) return "Esa contraseña es de las más usadas y fáciles de adivinar. Elige otra.";
  if (/^(.)\1+$/.test(p)) return "No uses el mismo carácter repetido.";
  const user = email?.split("@")[0]?.toLowerCase();
  if (user && user.length >= 4 && p.includes(user)) return "No uses tu correo dentro de la contraseña.";
  return null;
}
