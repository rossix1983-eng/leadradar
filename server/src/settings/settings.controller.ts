import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { SettingsService } from "./settings.service";
import {
  CreateApiKeyDto,
  SetWebhookActiveDto,
  InviteUserDto,
  SetUserRoleDto,
  SetUserStatusDto,
} from "./dto";
import { Roles } from "../auth/roles.decorator";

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

  @Post("users")
  @Roles("admin")
  @ApiOperation({ summary: "Inviter un utilisateur" })
  inviteUser(@Body() body: InviteUserDto) {
    return this.service.inviteUser(body);
  }

  @Patch("users/:id/role")
  @Roles("admin")
  @ApiOperation({ summary: "Changer le rôle d'un utilisateur" })
  setUserRole(@Param("id") id: string, @Body() body: SetUserRoleDto) {
    return this.service.setUserRole(id, body.role);
  }

  @Patch("users/:id/status")
  @Roles("admin")
  @ApiOperation({ summary: "Activer / désactiver un utilisateur" })
  setUserStatus(@Param("id") id: string, @Body() body: SetUserStatusDto) {
    return this.service.setUserStatus(id, body.status);
  }

  @Get("api-keys")
  @ApiOperation({ summary: "Clés API" })
  apiKeys() {
    return this.service.apiKeys();
  }

  @Post("api-keys")
  @Roles("admin")
  @ApiOperation({ summary: "Générer une clé API (secret affiché une fois)" })
  createApiKey(@Body() body: CreateApiKeyDto) {
    return this.service.createApiKey(body.label);
  }

  @Delete("api-keys/:id")
  @Roles("admin")
  @ApiOperation({ summary: "Révoquer une clé API" })
  revokeApiKey(@Param("id") id: string) {
    return this.service.revokeApiKey(id);
  }

  @Get("webhooks")
  @ApiOperation({ summary: "Webhooks configurés" })
  webhooks() {
    return this.service.webhooks();
  }

  @Patch("webhooks/:id")
  @Roles("admin")
  @ApiOperation({ summary: "Activer / désactiver un webhook" })
  setWebhookActive(
    @Param("id") id: string,
    @Body() body: SetWebhookActiveDto,
  ) {
    return this.service.setWebhookActive(id, body.active);
  }
}
