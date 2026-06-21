"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MailCheck } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";

export default function VerifyEmailPage() {
  const router = useRouter();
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
            onClick={() => toast.success("Email de vérification renvoyé")}
          >
            Renvoyer l&apos;email
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}
