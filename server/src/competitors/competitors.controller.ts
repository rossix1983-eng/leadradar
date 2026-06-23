import { Controller, Get, NotFoundException, Param } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { CompetitorsService } from "./competitors.service";

@ApiTags("Intelligence concurrentielle")
@Controller("competitors")
export class CompetitorsController {
  constructor(private readonly service: CompetitorsService) {}

  @Get()
  @ApiOperation({ summary: "Lister les concurrents suivis" })
  list() {
    return this.service.list();
  }

  @Get(":id")
  @ApiOperation({ summary: "Récupérer un concurrent par son identifiant" })
  async get(@Param("id") id: string) {
    const c = await this.service.get(id);
    if (!c) throw new NotFoundException();
    return c;
  }

  @Get(":id/swot")
  @ApiOperation({ summary: "Matrice SWOT générée pour un concurrent" })
  swot(@Param("id") id: string) {
    return this.service.swot(id);
  }
}
