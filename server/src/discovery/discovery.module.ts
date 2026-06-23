import { Module } from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";
import { DiscoveryController } from "./discovery.controller";
import { ScanSchedulerService } from "./scan-scheduler.service";

@Module({
  providers: [DiscoveryService, ScanSchedulerService],
  controllers: [DiscoveryController],
})
export class DiscoveryModule {}
