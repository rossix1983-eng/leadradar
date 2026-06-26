"use client";

import { useEffect, useState } from "react";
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
import { getLastEmail, clearLastEmail } from "@/lib/auth/last-email";

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<"credentials" | "twofa">("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [remembered, setRemembered] = useState(false);

  // Pre-fill the last email used on this device so the user only types their
  // password. Read after mount to avoid a hydration mismatch with localStorage.
  useEffect(() => {
    const last = getLastEmail();
    if (last) {
      setEmail(last);
      setRemembered(true);
    }
  }, []);

  const switchAccount = () => {
    clearLastEmail();
    setEmail("");
    setRemembered(false);
    setError(null);
  };

  const submitCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    const message = validateLoginForm({ email, password });
    setError(message);
    if (message) return;
    try {
      const { requires2fa } = await signIn(email, password);
      if (requires2fa) {
        setError(null);
        setStep("twofa");
        return;
      }
      toast.success("Connexion réussie");
      router.push("/dashboard");
    } catch {
      setError("Identifiants invalides.");
    }
  };

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.replace(/\D/g, "").length < 6) {
      setError("Saisissez le code à 6 chiffres.");
      return;
    }
    try {
      await signIn(email, password, code);
      toast.success("Connexion réussie");
      router.push("/dashboard");
    } catch {
      setError("Code d'authentification invalide.");
    }
  };

  if (step === "twofa") {
    return (
      <AuthShell
        title="Vérification en deux étapes"
        subtitle="Saisissez le code à 6 chiffres de votre application d'authentification."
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
            <div className="flex items-center justify-between">
              <Label htmlFor="email">Email professionnel</Label>
              {remembered && (
                <button
                  type="button"
                  onClick={switchAccount}
                  className="text-xs text-primary hover:underline"
                >
                  Changer de compte
                </button>
              )}
            </div>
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
              autoFocus={remembered}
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
