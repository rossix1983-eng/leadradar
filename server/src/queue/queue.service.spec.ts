import { QueueService } from "./queue.service";
import type { ScanJob } from "./job-queue";

test("delivers published jobs to the consumer on the inline path", async () => {
  delete process.env.RABBITMQ_URL;
  const service = new QueueService();
  const seen: ScanJob[] = [];
  await service.consume(async (job) => {
    seen.push(job);
  });
  await service.publish({ productId: "p1" });
  await service.publish({ productId: "p2" });
  expect(seen).toEqual([{ productId: "p1" }, { productId: "p2" }]);
});

test("publish before a consumer is registered is a no-op (inline)", async () => {
  delete process.env.RABBITMQ_URL;
  const service = new QueueService();
  await expect(service.publish({ productId: "p1" })).resolves.toBeUndefined();
});
