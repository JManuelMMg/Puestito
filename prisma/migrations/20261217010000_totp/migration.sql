-- App de códigos (TOTP) al entrar: administradores y vendedores. Reemplaza al código por SMS.
-- Las columnas securityPhone* y la tabla AuthChallenge quedan sin uso; no se borran aquí porque la
-- versión anterior del sitio todavía las lee mientras se publica esta.
ALTER TABLE "User" ADD COLUMN "totpSecret" TEXT;
ALTER TABLE "User" ADD COLUMN "totpEnabledAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "totpLastStep" INTEGER;
ALTER TABLE "User" ADD COLUMN "totpBackupCodes" TEXT[] DEFAULT ARRAY[]::TEXT[];
