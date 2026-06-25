import type { JobQueue, JobHandler, ScanJob } from "./job-queue";

// Default queue: runs the handler inline on publish (today's synchronous
// behaviour). The deterministic fallback when RABBITMQ_URL is unset.
export class InlineJobQueue implements JobQueue {
  private handler: JobHandler | null = null;

  async consume(handler: JobHandler): Promise<void> {
    this.handler = handler;
  }

  async publish(job: ScanJob): Promise<void> {
    if (this.handler) await this.handler(job);
  }
}
