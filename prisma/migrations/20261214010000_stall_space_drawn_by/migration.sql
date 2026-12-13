-- Quién trazó cada espacio del plano: la administración (ADMIN) o el propio vendedor (SELLER).
ALTER TABLE "StallSpace" ADD COLUMN "drawnBy" TEXT NOT NULL DEFAULT 'ADMIN';
