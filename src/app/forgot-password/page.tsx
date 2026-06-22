"use client";

import { useState } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { isValidEmail } from "@/lib/auth/validate";
import { requestPasswordReset } from "@/lib/auth/session";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email)) {
      setError("Saisissez une adresse email valide.");
      return;
    }
    setError(null);
    await requestPasswordReset(email);
    setSent(true);
  };

  return (
    <AuthShell
      title="Mot de passe oublié"
      subtitle={
        sent ? undefined : "Nous vous enverrons un lien de réinitialisation."
      }
      footer={
        <Link href="/login" className="text-primary hover:underline">
          Retour à la connexion
        </Link>
      }
    >
      {sent ? (
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-success/10 text-success">
            <MailCheck className="size-6" />
          </span>
          <p className="text-sm text-foreground">
            Si un compte existe pour{" "}
            <span className="font-medium">{email}</span>, un lien de
            réinitialisation vient d&apos;être envoyé.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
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
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full">
            Envoyer le lien
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
