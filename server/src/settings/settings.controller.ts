import { Controller, Get } from "@nestjs/common";
import { SettingsService } from "./settings.service";

@Controller("settings")
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  @Get("company")
  company() {
    return this.service.company();
  }

  @Get("users")
  users() {
    return this.service.users();
  }

  @Get("api-keys")
  apiKeys() {
    return this.service.apiKeys();
  }

  @Get("webhooks")
  webhooks() {
    return this.service.webhooks();
  }
}
