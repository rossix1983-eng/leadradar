-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "lastScanAt" TIMESTAMP(3),
ADD COLUMN     "nextScanAt" TIMESTAMP(3),
ADD COLUMN     "scanCadence" TEXT;
