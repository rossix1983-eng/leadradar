import type { Product as Row } from "@prisma/client";
import type { AnalysisFields } from "./analysis";

export interface ProductDto {
  id: string;
  url: string;
  type: string;
  description: string;
  derivedICP: string;
  targetMarket: string;
  intentKeywords: string[];
  createdAt: string;
  scanCadence: string | null;
  lastScanAt: string | null;
  nextScanAt: string | null;
}

export function serializeProduct(row: Row): ProductDto {
  return {
    id: row.id,
    url: row.url,
    type: row.type,
    description: row.description,
    derivedICP: row.derivedICP,
    targetMarket: row.targetMarket,
    intentKeywords: JSON.parse(row.intentKeywords) as string[],
    createdAt: row.createdAt.toISOString(),
    scanCadence: row.scanCadence ?? null,
    lastScanAt: row.lastScanAt ? row.lastScanAt.toISOString() : null,
    nextScanAt: row.nextScanAt ? row.nextScanAt.toISOString() : null,
  };
}

// Build a persistable row from an analysis result (keywords JSON-encoded, to
// match the rest of the schema's string[] convention).
export function toProductRow(
  product: AnalysisFields & { id: string; url: string },
  createdAt: Date = new Date(),
): Row {
  return {
    id: product.id,
    url: product.url,
    type: product.type,
    description: product.description,
    derivedICP: product.derivedICP,
    targetMarket: product.targetMarket,
    intentKeywords: JSON.stringify(product.intentKeywords),
    createdAt,
    scanCadence: null,
    lastScanAt: null,
    nextScanAt: null,
  };
}
