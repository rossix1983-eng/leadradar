"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { setToken } from "@/lib/auth/token";
import { AuthShell } from "@/components/auth/auth-shell";

function CallbackInner() {
  const router = useRouter();
  const token = useSearchParams().get("token");

  useEffect(() => {
    if (token) {
      setToken(token);
      router.replace("/dashboard");
    } else {
      router.replace("/login?error=oauth");
    }
  }, [token, router]);

  return (
    <AuthShell title="Connexion en cours" subtitle="Un instant…">
      <div className="py-8 text-center text-sm text-muted-foreground">
        Finalisation de votre connexion…
      </div>
    </AuthShell>
  );
}

export default function CallbackPage() {
  return (
    <Suspense
      fallback={
        <AuthShell title="Connexion en cours" subtitle="Un instant…">
          <div className="py-8 text-center text-sm text-muted-foreground">
            Finalisation de votre connexion…
          </div>
        </AuthShell>
      }
    >
      <CallbackInner />
    </Suspense>
  );
}
