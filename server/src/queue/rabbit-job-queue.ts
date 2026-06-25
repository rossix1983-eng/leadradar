import * as amqp from "amqplib";
import type { JobQueue, JobHandler, ScanJob } from "./job-queue";

const QUEUE = "leadradar.scans";

// RabbitMQ-backed durable queue (used when RABBITMQ_URL is configured). Publisher
// confirms guarantee the broker accepted each job; the consumer manually acks so
// a handler failure requeues nothing (dead-letter is a future concern).
export class RabbitJobQueue implements JobQueue {
  private channel: amqp.ConfirmChannel | null = null;
  private ready: Promise<amqp.ConfirmChannel> | null = null;

  constructor(private readonly url: string) {}

  private connect(): Promise<amqp.ConfirmChannel> {
    if (!this.ready) {
      this.ready = (async () => {
        const conn = await amqp.connect(this.url);
        const channel = await conn.createConfirmChannel();
        await channel.assertQueue(QUEUE, { durable: true });
        this.channel = channel;
        return channel;
      })();
    }
    return this.ready;
  }

  async publish(job: ScanJob): Promise<void> {
    const channel = await this.connect();
    await new Promise<void>((resolve, reject) => {
      channel.sendToQueue(
        QUEUE,
        Buffer.from(JSON.stringify(job)),
        { persistent: true },
        (err) => (err ? reject(err) : resolve()),
      );
    });
  }

  async consume(handler: JobHandler): Promise<void> {
    const channel = await this.connect();
    await channel.consume(
      QUEUE,
      (msg) => {
        if (!msg) return;
        const job = JSON.parse(msg.content.toString()) as ScanJob;
        handler(job)
          .then(() => channel.ack(msg))
          .catch(() => channel.nack(msg, false, false));
      },
      { noAck: false },
    );
  }
}
