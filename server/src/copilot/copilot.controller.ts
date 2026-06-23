import { Body, Controller, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { CopilotService } from "./copilot.service";
import { CopilotSendDto } from "./dto";

@ApiTags("Sales Copilot")
@Controller("copilot")
export class CopilotController {
  constructor(private readonly service: CopilotService) {}

  @Post("send")
  @ApiOperation({
    summary: "Envoyer un message au copilote commercial IA",
  })
  send(@Body() body: CopilotSendDto) {
    return this.service.send(
      body?.prompt ?? "",
      body?.history ?? [],
      body?.context,
    );
  }
}
