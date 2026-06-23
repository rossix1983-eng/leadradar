import { Body, Controller, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { CopilotService } from "./copilot.service";
import type { OpportunityContext } from "./context";

@ApiTags("Sales Copilot")
@Controller("copilot")
export class CopilotController {
  constructor(private readonly service: CopilotService) {}

  @Post("send")
  @ApiOperation({
    summary: "Envoyer un message au copilote commercial IA",
  })
  send(
    @Body()
    body: {
      history?: { role: "user" | "assistant"; content: string }[];
      prompt: string;
      context?: OpportunityContext;
    },
  ) {
    return this.service.send(
      body?.prompt ?? "",
      body?.history ?? [],
      body?.context,
    );
  }
}
