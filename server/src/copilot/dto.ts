import { ApiProperty } from "@nestjs/swagger";
import type { OpportunityContext } from "./context";

export class CopilotMessageDto {
  @ApiProperty({ enum: ["user", "assistant"] })
  role!: "user" | "assistant";

  @ApiProperty()
  content!: string;
}

export class CopilotSendDto {
  @ApiProperty({ example: "Rédige un email d'approche pour ce prospect." })
  prompt!: string;

  @ApiProperty({
    required: false,
    type: [CopilotMessageDto],
    description: "Historique de la conversation.",
  })
  history?: CopilotMessageDto[];

  @ApiProperty({
    required: false,
    description:
      "Opportunité sélectionnée pour ancrer la réponse sur ce prospect.",
  })
  context?: OpportunityContext;
}
