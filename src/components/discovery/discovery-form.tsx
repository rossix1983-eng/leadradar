"use client";

import { useState } from "react";
import { Radar, Loader2 } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { validateDiscoveryInput } from "@/lib/discovery/validate";

export function DiscoveryForm({
  onAnalyze,
  pending,
}: {
  onAnalyze: (input: { url: string; description: string }) => void;
  pending: boolean;
}) {
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const message = validateDiscoveryInput({ url, description });
    setError(message);
    if (!message) onAnalyze({ url: url.trim(), description: description.trim() });
  };

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Analyser votre offre</CardTitle>
        <CardDescription>
          Renseignez l&apos;URL de votre produit/SaaS/service/Shopify ou décrivez
          votre offre. LeadRadar en déduira votre client idéal et ses mots-clés
          d&apos;intention.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="discovery-url">URL du produit</Label>
            <Input
              id="discovery-url"
              type="url"
              inputMode="url"
              placeholder="https://votre-produit.io"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              aria-invalid={Boolean(error)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="discovery-description">
              Description de l&apos;offre
            </Label>
            <Textarea
              id="discovery-description"
              rows={4}
              placeholder="Décrivez ce que vous vendez, à qui, et le problème résolu…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-invalid={Boolean(error)}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" disabled={pending} className="gap-2">
            {pending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Analyse en cours…
              </>
            ) : (
              <>
                <Radar className="size-4" />
                Analyser l&apos;offre
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
