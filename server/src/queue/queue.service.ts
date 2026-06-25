import { Injectable, Logger } from "@nestjs/common";
import type { JobQueue, JobHandler, ScanJob } from "./job-queue";
import { InlineJobQueue } from "./inline-job-queue";
import { RabbitJobQueue } from "./rabbit-job-queue";

@Injectable()
export class QueueService {
  private readonly logger = new Logger("QueueService");
  private readonly backend: JobQueue;
  // Always-available inline queue; also the failure fallback for the real one.
  private readonly fallback = new InlineJobQueue();
  private readonly usingRabbit: boolean;

  constructor() {
    const url = process.env.RABBITMQ_URL;
    if (url) {
      this.backend = new RabbitJobQueue(url);
      this.usingRabbit = true;
      this.logger.log("Queue backend: RabbitMQ");
    } else {
      this.backend = this.fallback;
      this.usingRabbit = false;
      this.logger.log("Queue backend: inline");
    }
  }

  // Register the handler on the inline fallback (so a publish that falls back can
  // still run it) and, when active, on the real backend.
  async consume(handler: JobHandler): Promise<void> {
    await this.fallback.consume(handler);
    if (this.usingRabbit) {
      try {
        await this.backend.consume(handler);
      } catch (err) {
        this.logger.warn(`Queue consume failed: ${this.msg(err)}`);
      }
    }
  }

  async publish(job: ScanJob): Promise<void> {
    try {
      await this.backend.publish(job);
    } catch (err) {
      this.logger.warn(`Queue publish failed, running inline: ${this.msg(err)}`);
      await this.fallback.publish(job);
    }
  }

  private msg(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
  }
}
