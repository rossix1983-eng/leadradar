"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { dataClient } from "@/lib/data";
import type { Product, Opportunity } from "@/lib/data";
import { ErrorState } from "@/components/feature/error-state";
import { DiscoveryForm } from "./discovery-form";
import { ProductAnalysis } from "./product-analysis";
import { ScanResults } from "./scan-results";
import { SavedAnalyses } from "./saved-analyses";

export function DiscoveryEngine() {
  const [product, setProduct] = useState<Product | null>(null);
  const [results, setResults] = useState<Opportunity[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [rescanningId, setRescanningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noIntegration, setNoIntegration] = useState(false);

  // After an empty scan, ask the API whether any source is configured so the
  // results panel can show "configure integrations" vs "no opportunity".
  const resolveEmptyReason = async (found: Opportunity[]) => {
    if (found.length > 0) {
      setNoIntegration(false);
      return;
    }
    try {
      const { anyConfigured } = await dataClient.integrations.status();
      setNoIntegration(!anyConfigured);
    } catch {
      setNoIntegration(false);
    }
  };

  const refreshProducts = () => {
    dataClient.discovery
      .listProducts()
      .then(setProducts)
      .catch(() => {
        /* history is non-critical; ignore load failures */
      });
  };

  useEffect(refreshProducts, []);

  const handleAnalyze = async (input: { url: string; description: string }) => {
    setAnalyzing(true);
    setError(null);
    setResults(null);
    try {
      const analyzed = await dataClient.discovery.analyze(input);
      setProduct(analyzed);
      refreshProducts();
      toast.success("Offre analysée", {
        description: "Profil client idéal et mots-clés générés.",
      });
    } catch {
      setError("L'analyse de l'offre a échoué. Réessayez.");
      toast.error("Échec de l'analyse");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleScan = async () => {
    if (!product) return;
    setScanning(true);
    setError(null);
    try {
      const found = await dataClient.discovery.scan(product.id);
      setResults(found);
      await resolveEmptyReason(found);
      toast.success(`${found.length} opportunités détectées`);
    } catch {
      setError("Le scan des plateformes a échoué. Réessayez.");
      toast.error("Échec du scan");
    } finally {
      setScanning(false);
    }
  };

  const handleSchedule = async (saved: Product, cadence: string | null) => {
    try {
      await dataClient.discovery.setSchedule(saved.id, cadence);
      refreshProducts();
      toast.success(
        cadence ? "Scan programmé" : "Planification désactivée",
      );
    } catch {
      toast.error("La planification a échoué.");
    }
  };

  const handleRescan = async (saved: Product) => {
    setRescanningId(saved.id);
    setProduct(saved);
    setError(null);
    try {
      const found = await dataClient.discovery.rescan(saved.id);
      setResults(found);
      await resolveEmptyReason(found);
      toast.success(`${found.length} opportunités détectées`);
    } catch {
      setError("Le scan des plateformes a échoué. Réessayez.");
      toast.error("Échec du scan");
    } finally {
      setRescanningId(null);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <DiscoveryForm onAnalyze={handleAnalyze} pending={analyzing} />
        {error && <ErrorState message={error} />}
        {product && (
          <ProductAnalysis
            product={product}
            onScan={handleScan}
            scanning={scanning}
          />
        )}
        <SavedAnalyses
          products={products}
          onRescan={handleRescan}
          onSchedule={handleSchedule}
          rescanningId={rescanningId}
        />
      </div>
      <ScanResults
        results={results}
        scanning={scanning}
        noIntegration={noIntegration}
      />
    </div>
  );
}
