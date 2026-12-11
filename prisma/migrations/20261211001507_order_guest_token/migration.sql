-- AlterTable
ALTER TABLE "MarketplaceOrder" ADD COLUMN     "guestToken" TEXT;

-- CreateIndex
CREATE INDEX "MarketplaceOrder_guestToken_createdAt_idx" ON "MarketplaceOrder"("guestToken", "createdAt");
