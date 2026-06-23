import { Controller, Get, NotFoundException, Param } from "@nestjs/common";
import { CompetitorsService } from "./competitors.service";

@Controller("competitors")
export class CompetitorsController {
  constructor(private readonly service: CompetitorsService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Get(":id")
  async get(@Param("id") id: string) {
    const c = await this.service.get(id);
    if (!c) throw new NotFoundException();
    return c;
  }

  @Get(":id/swot")
  swot(@Param("id") id: string) {
    return this.service.swot(id);
  }
}
