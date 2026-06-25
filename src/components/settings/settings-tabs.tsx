"use client";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { CompanyTab } from "./company-tab";
import { TeamTab } from "./team-tab";
import { SubscriptionTab } from "./subscription-tab";
import { SecurityTab } from "./security-tab";
import { ApiTab } from "./api-tab";
import { IntegrationsTab } from "./integrations-tab";
import { AuditTab } from "./audit-tab";

export function SettingsTabs() {
  return (
    <Tabs defaultValue="company" className="space-y-6">
      <TabsList className="flex-wrap">
        <TabsTrigger value="company">Société</TabsTrigger>
        <TabsTrigger value="team">Équipe & rôles</TabsTrigger>
        <TabsTrigger value="subscription">Abonnement</TabsTrigger>
        <TabsTrigger value="security">Sécurité</TabsTrigger>
        <TabsTrigger value="api">API & Webhooks</TabsTrigger>
        <TabsTrigger value="integrations">Intégrations</TabsTrigger>
        <TabsTrigger value="audit">Journal d&apos;audit</TabsTrigger>
      </TabsList>
      <TabsContent value="company">
        <CompanyTab />
      </TabsContent>
      <TabsContent value="team">
        <TeamTab />
      </TabsContent>
      <TabsContent value="subscription">
        <SubscriptionTab />
      </TabsContent>
      <TabsContent value="security">
        <SecurityTab />
      </TabsContent>
      <TabsContent value="api">
        <ApiTab />
      </TabsContent>
      <TabsContent value="integrations">
        <IntegrationsTab />
      </TabsContent>
      <TabsContent value="audit">
        <AuditTab />
      </TabsContent>
    </Tabs>
  );
}
