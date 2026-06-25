import { InlineJobQueue } from "./inline-job-queue";
import type { ScanJob } from "./job-queue";

test("publish invokes the registered handler with the job", async () => {
  const queue = new InlineJobQueue();
  const seen: ScanJob[] = [];
  await queue.consume(async (job) => {
    seen.push(job);
  });
  await queue.publish({ productId: "prod-1" });
  expect(seen).toEqual([{ productId: "prod-1" }]);
});

test("publish before a handler is registered is a no-op", async () => {
  const queue = new InlineJobQueue();
  await expect(queue.publish({ productId: "prod-1" })).resolves.toBeUndefined();
});

test("publish awaits the handler (errors propagate to the publisher)", async () => {
  const queue = new InlineJobQueue();
  await queue.consume(async () => {
    throw new Error("boom");
  });
  await expect(queue.publish({ productId: "x" })).rejects.toThrow("boom");
});
