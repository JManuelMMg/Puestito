-- AlterTable
ALTER TABLE "PeyQr" ADD COLUMN     "marketplaceOrderId" TEXT;

-- AddForeignKey
ALTER TABLE "PeyQr" ADD CONSTRAINT "PeyQr_marketplaceOrderId_fkey" FOREIGN KEY ("marketplaceOrderId") REFERENCES "MarketplaceOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
