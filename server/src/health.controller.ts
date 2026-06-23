import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "./auth/public.decorator";

@ApiTags("Système")
@Controller("health")
export class HealthController {
  @Public()
  @Get()
  @ApiOperation({ summary: "Sonde de disponibilité (health check)" })
  check() {
    return { status: "ok" };
  }
}
