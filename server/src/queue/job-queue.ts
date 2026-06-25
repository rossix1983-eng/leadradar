// A scan job names the product whose scheduled scan should run.
export interface ScanJob {
  productId: string;
}

export type JobHandler = (job: ScanJob) => Promise<void>;

// Publish/consume seam for scheduled scans. Backed by RabbitMQ when
// RABBITMQ_URL is configured; runs inline otherwise.
export interface JobQueue {
  publish(job: ScanJob): Promise<void>;
  consume(handler: JobHandler): Promise<void>;
}
