import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";
import { QueueService } from "../queue/queue.service";

// Lightweight in-process scheduler for recurring scans. Opt-in via
// DISCOVERY_SCHEDULER so it never runs during tests or unintentionally. It
// decides which products are due and publishes one job per product; a worker
// (ScanConsumerService) runs them. With the inline queue this stays synchronous.
const TICK_MS = Number(process.env.DISCOVERY_SCHEDULER_TICK_MS ?? 60_000);

@Injectable()
export class ScanSchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("ScanScheduler");
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly queue: QueueService,
  ) {}

  onModuleInit(): void {
    if (!process.env.DISCOVERY_SCHEDULER) return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.logger.log(`Scheduled-scan loop started (every ${TICK_MS}ms)`);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  // Guarded so a slow tick never overlaps the next one.
  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const ids = await this.discovery.findDueProductIds();
      for (const productId of ids) await this.queue.publish({ productId });
      if (ids.length > 0) this.logger.log(`Queued ${ids.length} scheduled scan(s)`);
    } catch (err) {
      this.logger.error(
        `Scheduler tick failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    } finally {
      this.running = false;
    }
  }
}
