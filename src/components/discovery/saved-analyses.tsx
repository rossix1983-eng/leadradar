"use client";

import { History, Loader2, RotateCw, Clock } from "lucide-react";
import type { Product } from "@/lib/data";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/feature/empty-state";
import { formatRelativeDate, productTypeLabel } from "@/lib/format";

const CADENCE_VALUE = (c: Product["scanCadence"]) => c ?? "off";

export function SavedAnalyses({
  products,
  onRescan,
  onSchedule,
  rescanningId,
}: {
  products: Product[];
  onRescan: (product: Product) => void;
  onSchedule: (product: Product, cadence: string | null) => void;
  rescanningId: string | null;
}) {
  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex items-center gap-2">
          <History className="size-4 text-primary" />
          <CardTitle>Analyses sauvegardées</CardTitle>
        </div>
        <CardDescription>
          Relancez un scan à partir d&apos;une offre déjà analysée.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {products.length === 0 ? (
          <EmptyState
            icon={History}
            title="Aucune analyse sauvegardée"
            description="Analysez une offre pour la retrouver ici et relancer un scan à tout moment."
          />
        ) : (
          <ul className="divide-y divide-border">
            {products.map((product) => {
              const label = product.url || product.description;
              const rescanning = rescanningId === product.id;
              return (
                <li
                  key={product.id}
                  className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-foreground">
                        {label}
                      </span>
                      <Badge variant="secondary" className="shrink-0">
                        {productTypeLabel(product.type)}
                      </Badge>
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                      {product.intentKeywords.slice(0, 3).join(" · ")}
                      {product.createdAt && (
                        <> · {formatRelativeDate(product.createdAt)}</>
                      )}
                      {product.scanCadence && (
                        <Badge
                          variant="outline"
                          className="gap-1 border-primary/30 text-[10px] text-primary"
                        >
                          <Clock className="size-2.5" />
                          {product.scanCadence === "weekly"
                            ? "Hebdo"
                            : "Quotidien"}
                        </Badge>
                      )}
                    </p>
                  </div>
                  <Select
                    value={CADENCE_VALUE(product.scanCadence)}
                    onValueChange={(v) =>
                      onSchedule(product, v === "off" ? null : v)
                    }
                  >
                    <SelectTrigger
                      className="h-9 w-[7.5rem] shrink-0"
                      aria-label="Planifier le scan"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="off">Manuel</SelectItem>
                      <SelectItem value="daily">Quotidien</SelectItem>
                      <SelectItem value="weekly">Hebdomadaire</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0 gap-2"
                    onClick={() => onRescan(product)}
                    disabled={rescanning}
                  >
                    {rescanning ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <RotateCw className="size-4" />
                    )}
                    Relancer
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
