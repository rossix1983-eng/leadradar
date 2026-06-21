import { Body, Controller, Post } from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";

@Controller("discovery")
export class DiscoveryController {
  constructor(private readonly service: DiscoveryService) {}

  @Post("analyze")
  analyze(@Body() body: { url?: string; description?: string }) {
    return this.service.analyze(body ?? {});
  }

  @Post("scan")
  scan() {
    return this.service.scan();
  }
}
