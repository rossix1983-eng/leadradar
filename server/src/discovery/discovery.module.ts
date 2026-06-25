import { Module } from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";
import { DiscoveryController } from "./discovery.controller";
import { ScanSchedulerService } from "./scan-scheduler.service";
import { IntegrationsModule } from "../integrations/integrations.module";

@Module({
  imports: [IntegrationsModule],
  providers: [DiscoveryService, ScanSchedulerService],
  controllers: [DiscoveryController],
})
export class DiscoveryModule {}
