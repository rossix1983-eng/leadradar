"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { AdminOnly } from "@/components/auth/admin-only";
import { SettingsSection } from "./settings-section";
import { TwoFactorCard } from "./two-factor-card";

export function SecurityTab() {
  const [twoFa, setTwoFa] = useState(true);

  return (
    <div className="space-y-6">
      <TwoFactorCard />

      <SettingsSection
        title="Authentification à deux facteurs (2FA)"
        description="Renforcez la sécurité des connexions de votre équipe."
      >
        <AdminOnly
          fallback={
            <p className="text-sm text-muted-foreground">
              La politique de sécurité est gérée par les administrateurs.
            </p>
          }
        >
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="twofa" className="text-sm text-muted-foreground">
              Exiger la 2FA pour tous les utilisateurs
            </Label>
            <Switch
              id="twofa"
              checked={twoFa}
              onCheckedChange={(c) => {
                setTwoFa(c);
                toast.success(c ? "2FA activée" : "2FA désactivée");
              }}
            />
          </div>
        </AdminOnly>
      </SettingsSection>

      <SettingsSection
        title="Mot de passe"
        description="Dernière modification il y a 3 mois."
      >
        <Button
          variant="outline"
          onClick={() => toast.success("Email de réinitialisation envoyé")}
        >
          Changer le mot de passe
        </Button>
      </SettingsSection>
    </div>
  );
}
