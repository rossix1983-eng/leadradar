"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { MailCheck, CircleCheck, CircleX } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { verifyEmailToken, resendVerification } from "@/lib/auth/session";

function VerifyEmailInner() {
  const router = useRouter();
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"idle" | "verifying" | "ok" | "error">(
    token ? "verifying" : "idle",
  );

  useEffect(() => {
    if (!token) return;
    verifyEmailToken(token)
      .then(() => setState("ok"))
      .catch(() => setState("error"));
  }, [token]);

  if (state === "ok") {
    return (
      <AuthShell title="Email vérifié" subtitle="Votre compte est confirmé.">
        <div className="flex flex-col items-center gap-5 py-2 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-success/10 text-success">
            <CircleCheck className="size-7" />
          </span>
          <Button onClick={() => router.push("/dashboard")} className="w-full">
            Continuer vers le tableau de bord
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (state === "error") {
    return (
      <AuthShell title="Lien invalide" subtitle="Ce lien est invalide ou expiré.">
        <div className="flex flex-col items-center gap-5 py-2 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-destructive/10 text-destructive">
            <CircleX className="size-7" />
          </span>
          <Button
            variant="outline"
            onClick={() => router.push("/login")}
            className="w-full"
          >
            Retour à la connexion
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (state === "verifying") {
    return (
      <AuthShell title="Vérification en cours" subtitle="Un instant…">
        <div className="py-8 text-center text-sm text-muted-foreground">
          Validation de votre lien…
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Vérifiez votre email"
      subtitle="Un lien de confirmation vous a été envoyé."
      footer={
        <Link href="/login" className="text-primary hover:underline">
          Retour à la connexion
        </Link>
      }
    >
      <div className="flex flex-col items-center gap-5 py-2 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
          <MailCheck className="size-7" />
        </span>
        <p className="text-sm text-muted-foreground">
          Cliquez sur le lien dans l&apos;email pour activer votre compte. Pensez
          à vérifier vos spams.
        </p>
        <div className="grid w-full gap-2">
          <Button onClick={() => router.push("/dashboard")} className="w-full">
            Continuer vers le tableau de bord
          </Button>
          <Button
            variant="outline"
            className="w-full"
            onClick={async () => {
              await resendVerification("");
              toast.success("Email de vérification renvoyé");
            }}
          >
            Renvoyer l&apos;email
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <AuthShell title="Vérifiez votre email" subtitle="Un instant…">
          <div className="py-8 text-center text-sm text-muted-foreground">
            Chargement…
          </div>
        </AuthShell>
      }
    >
      <VerifyEmailInner />
    </Suspense>
  );
}
