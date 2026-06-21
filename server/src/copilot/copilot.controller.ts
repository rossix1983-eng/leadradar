import { Body, Controller, Post } from "@nestjs/common";
import { CopilotService } from "./copilot.service";

@Controller("copilot")
export class CopilotController {
  constructor(private readonly service: CopilotService) {}

  @Post("send")
  send(@Body() body: { history?: unknown; prompt: string }) {
    return this.service.send(body?.prompt ?? "");
  }
}
