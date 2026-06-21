"use client";

import { Target, Search, Loader2, Sparkles } from "lucide-react";
import type { Product } from "@/lib/data";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { productTypeLabel } from "@/lib/format";

export function ProductAnalysis({
  product,
  onScan,
  scanning,
}: {
  product: Product;
  onScan: () => void;
  scanning: boolean;
}) {
  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" />
          <CardTitle>Profil client idéal détecté</CardTitle>
          <Badge variant="secondary" className="ml-auto">
            {productTypeLabel(product.type)}
          </Badge>
        </div>
        <CardDescription>{product.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Target className="size-4 text-muted-foreground" />
            Client idéal (ICP)
          </p>
          <p className="text-sm text-muted-foreground">{product.derivedICP}</p>
        </div>
        <Separator />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-foreground">Marché cible</p>
          <p className="text-sm text-muted-foreground">{product.targetMarket}</p>
        </div>
        <Separator />
        <div className="space-y-2">
          <p className="text-sm font-semibold text-foreground">
            Mots-clés d&apos;intention
          </p>
          <div className="flex flex-wrap gap-2">
            {product.intentKeywords.map((kw) => (
              <Badge key={kw} variant="outline">
                {kw}
              </Badge>
            ))}
          </div>
        </div>
      </CardContent>
      <CardFooter>
        <Button onClick={onScan} disabled={scanning} className="gap-2">
          {scanning ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Scan des plateformes…
            </>
          ) : (
            <>
              <Search className="size-4" />
              Lancer le scan
            </>
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}
