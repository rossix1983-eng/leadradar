import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { PrismaModule } from "./prisma/prisma.module";
import { OpportunitiesModule } from "./opportunities/opportunities.module";
import { DashboardModule } from "./dashboard/dashboard.module";

@Module({
  imports: [PrismaModule, OpportunitiesModule, DashboardModule],
  controllers: [HealthController],
})
export class AppModule {}
