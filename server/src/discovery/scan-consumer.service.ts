import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";
import { QueueService } from "../queue/queue.service";

// Registers the scan-job handler on the queue. With the inline queue this makes
// publish run the scan synchronously (today's behaviour); with RabbitMQ it
// consumes jobs off the durable queue.
@Injectable()
export class ScanConsumerService implements OnModuleInit {
  private readonly logger = new Logger("ScanConsumer");

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly queue: QueueService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.queue.consume((job) => this.discovery.runScheduledScan(job.productId));
    this.logger.log("Scan-job consumer registered");
  }
}
