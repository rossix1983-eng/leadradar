import { Body, Controller, Post } from "@nestjs/common";
import { CopilotService } from "./copilot.service";
import type { OpportunityContext } from "./context";

@Controller("copilot")
export class CopilotController {
  constructor(private readonly service: CopilotService) {}

  @Post("send")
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
