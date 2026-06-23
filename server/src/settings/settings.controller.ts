import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { SettingsService } from "./settings.service";

@ApiTags("Paramètres")
@Controller("settings")
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  @Get("company")
  @ApiOperation({ summary: "Profil de la société" })
  company() {
    return this.service.company();
  }

  @Get("users")
  @ApiOperation({ summary: "Utilisateurs de l'organisation" })
  users() {
    return this.service.users();
  }

  @Get("api-keys")
  @ApiOperation({ summary: "Clés API" })
  apiKeys() {
    return this.service.apiKeys();
  }

  @Get("webhooks")
  @ApiOperation({ summary: "Webhooks configurés" })
  webhooks() {
    return this.service.webhooks();
  }
}
