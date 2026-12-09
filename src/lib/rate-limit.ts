/**
 * Protección contra brute force para login y endpoints sensibles.
 * Almacena intentos fallidos en memoria.
 * Para producción, usar Redis/Upstash.
 */

interface FailedAttempt {
  count: number;
  lastAttempt: number;
  blockedUntil?: number;
}

const loginAttempts = new Map<string, FailedAttempt>();
const MAX_ATTEMPTS = 5;
const BLOCK_DURATION = 15 * 60 * 1000; // 15 minutos
const ATTEMPT_WINDOW = 15 * 60 * 1000; // 15 minutos

export function checkLoginAttempts(identifier: string): {
  allowed: boolean;
  remainingAttempts: number;
  blockedUntil?: number;
} {
  const now = Date.now();
  const record = loginAttempts.get(identifier);

  // Si no hay registro o expiró, permitir
  if (!record || now > (record.blockedUntil || record.lastAttempt + ATTEMPT_WINDOW)) {
    return { allowed: true, remainingAttempts: MAX_ATTEMPTS };
  }

  // Si está bloqueado, no permitir
  if (record.blockedUntil && now < record.blockedUntil) {
    return {
      allowed: false,
      remainingAttempts: 0,
      blockedUntil: record.blockedUntil,
    };
  }

  // Si hay intentos pero no bloqueado, verificar límite
  if (record.count >= MAX_ATTEMPTS) {
    const blockedUntil = now + BLOCK_DURATION;
    record.blockedUntil = blockedUntil;
    loginAttempts.set(identifier, record);
    return {
      allowed: false,
      remainingAttempts: 0,
      blockedUntil,
    };
  }

  return {
    allowed: true,
    remainingAttempts: MAX_ATTEMPTS - record.count,
  };
}

export function recordFailedAttempt(identifier: string): void {
  const now = Date.now();
  const record = loginAttempts.get(identifier);

  if (!record || now > (record.blockedUntil || record.lastAttempt + ATTEMPT_WINDOW)) {
    loginAttempts.set(identifier, {
      count: 1,
      lastAttempt: now,
    });
  } else {
    record.count++;
    record.lastAttempt = now;
    loginAttempts.set(identifier, record);
  }
}

export function recordSuccessfulAttempt(identifier: string): void {
  loginAttempts.delete(identifier);
}

export function getBlockTimeRemaining(blockedUntil: number): number {
  return Math.max(0, blockedUntil - Date.now());
}
