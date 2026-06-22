"use client";

import { useState } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { toast } from "sonner";
import { ShieldCheck, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { SettingsSection } from "./settings-section";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { setup2fa, enable2fa, disable2fa } from "@/lib/auth/session";

type Mode = "idle" | "enrolling" | "disabling";

export function TwoFactorCard() {
  const { user } = useCurrentUser();
  const [override, setOverride] = useState<boolean | null>(null);
  const enabled = override ?? user?.twoFactorEnabled ?? false;

  const [mode, setMode] = useState<Mode>("idle");
  const [secret, setSecret] = useState("");
  const [qr, setQr] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setMode("idle");
    setSecret("");
    setQr("");
    setCode("");
    setError(null);
  };

  const startEnroll = async () => {
    setError(null);
    setBusy(true);
    try {
      const { secret, otpauthUri } = await setup2fa();
      const dataUrl = await QRCode.toDataURL(otpauthUri, {
        width: 180,
        margin: 1,
      });
      setSecret(secret);
      setQr(dataUrl);
      setMode("enrolling");
    } catch {
      setError("Impossible de démarrer la configuration. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const confirmEnable = async () => {
    if (code.replace(/\D/g, "").length < 6) {
      setError("Saisissez le code à 6 chiffres.");
      return;
    }
    setBusy(true);
    try {
      await enable2fa(code);
      setOverride(true);
      reset();
      toast.success("Authentification à deux facteurs activée");
    } catch {
      setError("Code invalide. Vérifiez votre application d'authentification.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDisable = async () => {
    if (code.replace(/\D/g, "").length < 6) {
      setError("Saisissez le code à 6 chiffres pour confirmer.");
      return;
    }
    setBusy(true);
    try {
      await disable2fa(code);
      setOverride(false);
      reset();
      toast.success("Authentification à deux facteurs désactivée");
    } catch {
      setError("Code invalide.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSection
      title="Votre authentification à deux facteurs"
      description="Protégez votre compte avec un code à usage unique (TOTP) généré par une application comme Google Authenticator ou 1Password."
      action={
        enabled ? (
          <Badge className="gap-1 bg-success/10 text-success hover:bg-success/10">
            <ShieldCheck className="size-3.5" />
            Activée
          </Badge>
        ) : (
          <Badge variant="outline" className="gap-1 text-muted-foreground">
            <ShieldAlert className="size-3.5" />
            Désactivée
          </Badge>
        )
      }
    >
      {mode === "idle" && (
        <div className="flex flex-wrap items-center gap-3">
          {enabled ? (
            <Button
              variant="outline"
              onClick={() => {
                setError(null);
                setCode("");
                setMode("disabling");
              }}
            >
              Désactiver la 2FA
            </Button>
          ) : (
            <Button onClick={startEnroll} disabled={busy}>
              {busy ? "Préparation…" : "Activer la 2FA"}
            </Button>
          )}
        </div>
      )}

      {mode === "enrolling" && (
        <div className="space-y-4">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Scannez ce QR code dans votre application d&apos;authentification.</li>
            <li>Saisissez le code à 6 chiffres affiché pour confirmer.</li>
          </ol>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {qr && (
              <Image
                src={qr}
                alt="QR code de configuration 2FA"
                width={180}
                height={180}
                unoptimized
                className="rounded-md border border-border"
              />
            )}
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">
                Ou saisissez la clé manuellement :
              </p>
              <code className="block break-all rounded-md border border-border bg-muted px-3 py-2 font-mono text-sm">
                {secret}
              </code>
            </div>
          </div>
          <div className="max-w-xs space-y-2">
            <Label htmlFor="enroll-code">Code de vérification</Label>
            <Input
              id="enroll-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="text-center tracking-[0.4em]"
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button onClick={confirmEnable} disabled={busy}>
              {busy ? "Vérification…" : "Confirmer et activer"}
            </Button>
            <Button variant="ghost" onClick={reset} disabled={busy}>
              Annuler
            </Button>
          </div>
        </div>
      )}

      {mode === "disabling" && (
        <div className="max-w-xs space-y-3">
          <div className="space-y-2">
            <Label htmlFor="disable-code">
              Code de vérification pour confirmer
            </Label>
            <Input
              id="disable-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="text-center tracking-[0.4em]"
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              variant="destructive"
              onClick={confirmDisable}
              disabled={busy}
            >
              {busy ? "…" : "Confirmer la désactivation"}
            </Button>
            <Button variant="ghost" onClick={reset} disabled={busy}>
              Annuler
            </Button>
          </div>
        </div>
      )}
    </SettingsSection>
  );
}
