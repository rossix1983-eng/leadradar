import { Controller, Get, Query } from "@nestjs/common";
import { AuditService } from "./audit.service";
import { Roles } from "../auth/roles.decorator";

@Controller("audit")
@Roles("admin")
export class AuditController {
  constructor(private readonly service: AuditService) {}

  @Get()
  list(@Query("limit") limit?: string) {
    return this.service.list(limit ? Number(limit) : 50);
  }
}
