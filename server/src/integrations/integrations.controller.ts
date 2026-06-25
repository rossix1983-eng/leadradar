import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { IntegrationsService } from "./integrations.service";
import { SaveIntegrationDto } from "./dto";
import { Roles } from "../auth/roles.decorator";

@ApiTags("Intégrations")
@Controller("integrations")
@Roles("admin", "manager")
export class IntegrationsController {
  constructor(private readonly service: IntegrationsService) {}

  @Get()
  @ApiOperation({ summary: "Lister les connecteurs (secrets masqués)" })
  list() {
    return this.service.list();
  }

  @Get("status")
  @ApiOperation({ summary: "Au moins un connecteur est-il configuré ?" })
  async status() {
    return { anyConfigured: await this.service.anyConfigured() };
  }

  @Put(":id")
  @Roles("admin")
  @ApiOperation({ summary: "Enregistrer les identifiants d'un connecteur" })
  save(@Param("id") id: string, @Body() body: SaveIntegrationDto) {
    return this.service.upsert(id, body);
  }

  @Post(":id/test")
  @Roles("admin")
  @ApiOperation({ summary: "Tester la connexion d'un connecteur" })
  test(@Param("id") id: string) {
    return this.service.test(id);
  }

  @Delete(":id")
  @Roles("admin")
  @ApiOperation({ summary: "Supprimer les identifiants d'un connecteur" })
  remove(@Param("id") id: string) {
    return this.service.remove(id);
  }
}
