-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "promoPrice" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "Stall" ADD COLUMN     "latitude" DECIMAL(10,7),
ADD COLUMN     "longitude" DECIMAL(10,7),
ADD COLUMN     "promotion" TEXT,
ADD COLUMN     "zone" TEXT;

-- CreateTable
CREATE TABLE "StallReview" (
    "id" TEXT NOT NULL,
    "stallId" TEXT NOT NULL,
    "customerId" TEXT,
    "authorName" TEXT,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StallReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StallReview_stallId_createdAt_idx" ON "StallReview"("stallId", "createdAt");

-- AddForeignKey
ALTER TABLE "StallReview" ADD CONSTRAINT "StallReview_stallId_fkey" FOREIGN KEY ("stallId") REFERENCES "Stall"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StallReview" ADD CONSTRAINT "StallReview_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
