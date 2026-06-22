"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AuthShell } from "@/components/auth/auth-shell";
import { SocialButtons } from "@/components/auth/social-buttons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { validateLoginForm } from "@/lib/auth/validate";
import { signIn } from "@/lib/auth/session";

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<"credentials" | "twofa">("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submitCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    const message = validateLoginForm({ email, password });
    setError(message);
    if (!message) {
      setStep("twofa");
      toast.success("Code de vérification envoyé");
    }
  };

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.replace(/\D/g, "").length < 6) {
      setError("Saisissez le code à 6 chiffres.");
      return;
    }
    try {
      await signIn(email, password);
      toast.success("Connexion réussie");
      router.push("/dashboard");
    } catch {
      setError("Identifiants invalides.");
      setStep("credentials");
    }
  };

  if (step === "twofa") {
    return (
      <AuthShell
        title="Vérification en deux étapes"
        subtitle={`Saisissez le code à 6 chiffres envoyé à ${email}.`}
        footer={
          <button
            className="text-primary hover:underline"
            onClick={() => setStep("credentials")}
          >
            Revenir à la connexion
          </button>
        }
      >
        <form onSubmit={submitCode} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="code">Code de vérification</Label>
            <Input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="text-center tracking-[0.5em]"
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full">
            Vérifier
          </Button>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Connexion"
      subtitle="Accédez à votre espace LeadRadar."
      footer={
        <>
          Pas encore de compte ?{" "}
          <Link href="/register" className="text-primary hover:underline">
            Créer un compte
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        <SocialButtons />
        <div className="flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-xs text-muted-foreground">ou</span>
          <Separator className="flex-1" />
        </div>
        <form onSubmit={submitCredentials} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="email">Email professionnel</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="vous@entreprise.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Mot de passe</Label>
              <Link
                href="/forgot-password"
                className="text-xs text-primary hover:underline"
              >
                Mot de passe oublié ?
              </Link>
            </div>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full">
            Se connecter
          </Button>
        </form>
      </div>
    </AuthShell>
  );
}
