import { DiscoveryService } from "./discovery.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { IntegrationsService } from "../integrations/integrations.service";

test("findDueProductIds returns ids of scheduled products whose next run has passed", async () => {
  const past = new Date("2020-01-01T00:00:00.000Z");
  const future = new Date("2999-01-01T00:00:00.000Z");
  const prisma = {
    product: {
      findMany: async () => [
        { id: "due-1", scanCadence: "daily", nextScanAt: past },
        { id: "later", scanCadence: "weekly", nextScanAt: future },
        { id: "off", scanCadence: null, nextScanAt: null },
      ],
    },
  } as unknown as PrismaService;

  const service = new DiscoveryService(prisma, {} as IntegrationsService);
  const ids = await service.findDueProductIds(new Date("2021-01-01T00:00:00.000Z"));

  expect(ids).toEqual(["due-1"]);
});
