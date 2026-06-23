import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";
import { Roles } from "../auth/roles.decorator";

@Controller("discovery")
@Roles("admin", "manager")
export class DiscoveryController {
  constructor(private readonly service: DiscoveryService) {}

  @Post("analyze")
  analyze(@Body() body: { url?: string; description?: string }) {
    return this.service.analyze(body ?? {});
  }

  @Post("scan")
  scan(
    @Body()
    body?: { url?: string; description?: string; keywords?: string[] },
  ) {
    return this.service.scan(body ?? {});
  }

  @Get("products")
  listProducts() {
    return this.service.listProducts();
  }

  @Post("products/:id/scan")
  rescan(@Param("id") id: string) {
    return this.service.rescan(id);
  }

  @Patch("products/:id/schedule")
  setSchedule(
    @Param("id") id: string,
    @Body() body: { cadence: string | null },
  ) {
    return this.service.setSchedule(id, body?.cadence ?? null);
  }
}
