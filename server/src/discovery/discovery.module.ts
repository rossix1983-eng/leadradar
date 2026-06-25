import { Module } from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";
import { DiscoveryController } from "./discovery.controller";
import { ScanSchedulerService } from "./scan-scheduler.service";
import { ScanConsumerService } from "./scan-consumer.service";
import { IntegrationsModule } from "../integrations/integrations.module";
import { QueueModule } from "../queue/queue.module";

@Module({
  imports: [IntegrationsModule, QueueModule],
  providers: [DiscoveryService, ScanSchedulerService, ScanConsumerService],
  controllers: [DiscoveryController],
})
export class DiscoveryModule {}
