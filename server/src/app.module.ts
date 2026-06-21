import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { PrismaModule } from "./prisma/prisma.module";
import { OpportunitiesModule } from "./opportunities/opportunities.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { CompetitorsModule } from "./competitors/competitors.module";
import { DiscoveryModule } from "./discovery/discovery.module";
import { SettingsModule } from "./settings/settings.module";
import { CopilotModule } from "./copilot/copilot.module";

@Module({
  imports: [
    PrismaModule,
    OpportunitiesModule,
    DashboardModule,
    CompetitorsModule,
    DiscoveryModule,
    SettingsModule,
    CopilotModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
