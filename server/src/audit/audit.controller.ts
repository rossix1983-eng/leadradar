import { Controller, Get, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { AuditService } from "./audit.service";
import { Roles } from "../auth/roles.decorator";

@ApiTags("Audit")
@Controller("audit")
@Roles("admin")
export class AuditController {
  constructor(private readonly service: AuditService) {}

  @Get()
  @ApiOperation({ summary: "Journal d'audit (admin)" })
  list(@Query("limit") limit?: string) {
    return this.service.list(limit ? Number(limit) : 50);
  }
}
