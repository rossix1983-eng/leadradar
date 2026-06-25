import { Module } from "@nestjs/common";
import { APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerModule, ThrottlerGuard } from "@nestjs/throttler";
import { HealthController } from "./health.controller";
import { PrismaModule } from "./prisma/prisma.module";
import { CacheModule } from "./cache/cache.module";
import { StorageModule } from "./storage/storage.module";
import { OpportunitiesModule } from "./opportunities/opportunities.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { CompetitorsModule } from "./competitors/competitors.module";
import { DiscoveryModule } from "./discovery/discovery.module";
import { SettingsModule } from "./settings/settings.module";
import { IntegrationsModule } from "./integrations/integrations.module";
import { CopilotModule } from "./copilot/copilot.module";
import { AuthModule } from "./auth/auth.module";
import { AuditModule } from "./audit/audit.module";
import { JwtAuthGuard } from "./auth/jwt-auth.guard";
import { RolesGuard } from "./auth/roles.guard";
import { LoggingInterceptor } from "./common/logging.interceptor";

@Module({
  imports: [
    // Global rate limit: 120 requests per minute per IP.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    CacheModule,
    StorageModule,
    AuthModule,
    AuditModule,
    OpportunitiesModule,
    DashboardModule,
    CompetitorsModule,
    DiscoveryModule,
    SettingsModule,
    IntegrationsModule,
    CopilotModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
  ],
})
export class AppModule {}
