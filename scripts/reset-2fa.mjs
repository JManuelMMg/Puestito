/**
 * Recuperación: alguien perdió su celular y también sus códigos de respaldo.
 *   npm run auth:reset-2fa -- correo@ejemplo.com
 * Quita la verificación en dos pasos: entrará solo con su contraseña y podrá activarla de nuevo. Antes, confirma en persona que es esa persona.
 */
import { PrismaClient } from "@prisma/client";

const email = process.argv[2]?.toLowerCase().trim();
if (!email?.includes("@")) {
  console.error("Uso: npm run auth:reset-2fa -- correo@ejemplo.com");
  process.exit(1);
}
const prisma = new PrismaClient();
try {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new Error("No existe una cuenta con ese correo.");
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null, totpBackupCodes: [] } }),
    prisma.auditLog.create({ data: { actorId: null, action: "auth.2fa_reset", entityType: "User", entityId: user.id, metadata: { via: "script" } } }),
  ]);
  console.log("Listo: ya puede entrar solo con su contraseña y activarla de nuevo en su cuenta.");
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
