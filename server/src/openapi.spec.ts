import { Test } from "@nestjs/testing";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import type { OpenAPIObject } from "@nestjs/swagger";

import { AuthController } from "./auth/auth.controller";
import { AuthService } from "./auth/auth.service";
import { DashboardController } from "./dashboard/dashboard.controller";
import { DashboardService } from "./dashboard/dashboard.service";
import { DiscoveryController } from "./discovery/discovery.controller";
import { DiscoveryService } from "./discovery/discovery.service";
import { OpportunitiesController } from "./opportunities/opportunities.controller";
import { OpportunitiesService } from "./opportunities/opportunities.service";
import { CompetitorsController } from "./competitors/competitors.controller";
import { CompetitorsService } from "./competitors/competitors.service";
import { CopilotController } from "./copilot/copilot.controller";
import { CopilotService } from "./copilot/copilot.service";
import { SettingsController } from "./settings/settings.controller";
import { SettingsService } from "./settings/settings.service";
import { AuditController } from "./audit/audit.controller";
import { AuditService } from "./audit/audit.service";
import { HealthController } from "./health.controller";

// Build the OpenAPI document from every controller (services stubbed) without
// touching the database, mirroring the wiring in main.ts.
async function buildDocument(): Promise<OpenAPIObject> {
  const stub = {} as const;
  const moduleRef = await Test.createTestingModule({
    controllers: [
      AuthController,
      DashboardController,
      DiscoveryController,
      OpportunitiesController,
      CompetitorsController,
      CopilotController,
      SettingsController,
      AuditController,
      HealthController,
    ],
    providers: [
      { provide: AuthService, useValue: stub },
      { provide: DashboardService, useValue: stub },
      { provide: DiscoveryService, useValue: stub },
      { provide: OpportunitiesService, useValue: stub },
      { provide: CompetitorsService, useValue: stub },
      { provide: CopilotService, useValue: stub },
      { provide: SettingsService, useValue: stub },
      { provide: AuditService, useValue: stub },
    ],
  }).compile();

  const app = moduleRef.createNestApplication();
  const config = new DocumentBuilder()
    .setTitle("LeadRadar API")
    .setVersion("1.0")
    .addBearerAuth()
    .build();
  const doc = SwaggerModule.createDocument(app, config);
  await app.close();
  return doc;
}

function operations(doc: OpenAPIObject) {
  return Object.entries(doc.paths).flatMap(([path, item]) =>
    Object.entries(item as Record<string, { summary?: string; tags?: string[] }>)
      .filter(([method]) =>
        ["get", "post", "patch", "put", "delete"].includes(method),
      )
      .map(([method, op]) => ({ path, method, ...op })),
  );
}

describe("OpenAPI document", () => {
  it("exposes the key routes", async () => {
    const doc = await buildDocument();
    expect(doc.paths["/auth/login"]).toBeDefined();
    expect(doc.paths["/opportunities/import"]).toBeDefined();
    expect(doc.paths["/dashboard/kpis"]).toBeDefined();
    expect(doc.paths["/discovery/analyze"]).toBeDefined();
    expect(doc.paths["/competitors/{id}/swot"]).toBeDefined();
  });

  it("groups every module under a tag", async () => {
    const doc = await buildDocument();
    const tags = new Set(operations(doc).flatMap((op) => op.tags ?? []));
    for (const expected of [
      "Authentification",
      "Dashboard",
      "Buyer Discovery",
      "CRM",
      "Intelligence concurrentielle",
      "Sales Copilot",
      "Paramètres",
      "Audit",
      "Système",
    ]) {
      expect(tags).toContain(expected);
    }
  });

  it("documents every operation with a summary", async () => {
    const doc = await buildDocument();
    const undocumented = operations(doc).filter((op) => !op.summary);
    expect(undocumented).toEqual([]);
  });

  it("documents request body schemas from DTOs", async () => {
    const doc = await buildDocument();
    const schemas = doc.components?.schemas ?? {};
    for (const dto of [
      "ImportOpportunityDto",
      "LoginDto",
      "AnalyzeDto",
      "CopilotSendDto",
    ]) {
      expect(schemas[dto]).toBeDefined();
    }

    // The import endpoint references its DTO and exposes the documented fields.
    const importBody = (
      doc.paths["/opportunities/import"].post as {
        requestBody?: {
          content: Record<string, { schema: { $ref?: string } }>;
        };
      }
    ).requestBody;
    expect(importBody?.content["application/json"].schema.$ref).toContain(
      "ImportOpportunityDto",
    );
    const importSchema = schemas.ImportOpportunityDto as {
      properties?: Record<string, unknown>;
    };
    expect(importSchema.properties).toHaveProperty("username");
    expect(importSchema.properties).toHaveProperty("intentScore");
  });
});
