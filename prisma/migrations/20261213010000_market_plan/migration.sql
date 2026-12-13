-- Plano del mercado: contorno de la plaza y espacio (polígono) de cada puesto.
ALTER TABLE "Market" ADD COLUMN "boundary" JSONB;

CREATE TABLE "StallSpace" (
    "id" TEXT NOT NULL,
    "marketId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "zone" TEXT,
    "polygon" JSONB NOT NULL,
    "areaM2" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StallSpace_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StallSpace_marketId_number_key" ON "StallSpace"("marketId", "number");

ALTER TABLE "StallSpace" ADD CONSTRAINT "StallSpace_marketId_fkey" FOREIGN KEY ("marketId") REFERENCES "Market"("id") ON DELETE CASCADE ON UPDATE CASCADE;
