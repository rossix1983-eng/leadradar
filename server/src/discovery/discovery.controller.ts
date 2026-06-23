import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { DiscoveryService } from "./discovery.service";
import { Roles } from "../auth/roles.decorator";

@ApiTags("Buyer Discovery")
@Controller("discovery")
@Roles("admin", "manager")
export class DiscoveryController {
  constructor(private readonly service: DiscoveryService) {}

  @Post("analyze")
  @ApiOperation({ summary: "Analyser une offre et dériver l'ICP + mots-clés" })
  analyze(@Body() body: { url?: string; description?: string }) {
    return this.service.analyze(body ?? {});
  }

  @Post("scan")
  @ApiOperation({ summary: "Scanner les sources publiques pour des prospects" })
  scan(
    @Body()
    body?: { url?: string; description?: string; keywords?: string[] },
  ) {
    return this.service.scan(body ?? {});
  }

  @Get("products")
  @ApiOperation({ summary: "Lister les analyses d'offres sauvegardées" })
  listProducts() {
    return this.service.listProducts();
  }

  @Post("products/:id/scan")
  @ApiOperation({ summary: "Relancer un scan pour une analyse sauvegardée" })
  rescan(@Param("id") id: string) {
    return this.service.rescan(id);
  }

  @Patch("products/:id/schedule")
  @ApiOperation({ summary: "Configurer la cadence de scan récurrent" })
  setSchedule(
    @Param("id") id: string,
    @Body() body: { cadence: string | null },
  ) {
    return this.service.setSchedule(id, body?.cadence ?? null);
  }
}
