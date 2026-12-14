-- Contenido exacto de cada pieza ("600 ml") y piezas por paquete/caja. Columnas opcionales:
-- los productos existentes no cambian.
ALTER TABLE "Product" ADD COLUMN "content" VARCHAR(40);
ALTER TABLE "Product" ADD COLUMN "packSize" INTEGER;
