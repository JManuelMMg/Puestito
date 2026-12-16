/**
 * Recuperación: alguien perdió o cambió su celular y ya no recibe el código.
 *   npm run auth:reset-phone -- correo@ejemplo.com 5512345678
 * El siguiente código llegará al número nuevo. Antes de usarlo, confirma en persona que es esa persona.
 * Usa DATABASE_URL del entorno.
 */
import { PrismaClient } from "@prisma/client";

const [email, rawPhone] = process.argv.slice(2);
const digits = (rawPhone ?? "").replace(/\D/g, "").slice(-10);
if (!email?.includes("@") || !/^[2-9]\d{9}$/.test(digits)) {
  console.error("Uso: npm run auth:reset-phone -- correo@ejemplo.com 5512345678");
  process.exit(1);
}
const prisma = new PrismaClient();
try {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() }, select: { id: true } });
  if (!user) throw new Error("No existe una cuenta con ese correo.");
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { phone: `+52${digits}`, securityPhone: null, securityPhoneVerifiedAt: null } }),
    prisma.authChallenge.deleteMany({ where: { subject: user.id } }),
    prisma.auditLog.create({ data: { actorId: null, action: "auth.security_phone_reset", entityType: "User", entityId: user.id, metadata: { last4: digits.slice(-4), via: "script" } } }),
  ]);
  console.log(`Listo: el próximo código llegará al celular terminado en ${digits.slice(-4)}.`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
