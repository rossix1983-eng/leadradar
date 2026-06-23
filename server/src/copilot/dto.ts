import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsArray,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from "class-validator";
import type { OpportunityContext } from "./context";

export class CopilotMessageDto {
  @ApiProperty({ enum: ["user", "assistant"] })
  @IsIn(["user", "assistant"])
  role!: "user" | "assistant";

  @ApiProperty()
  @IsString()
  content!: string;
}

export class CopilotSendDto {
  @ApiProperty({ example: "Rédige un email d'approche pour ce prospect." })
  @IsString()
  prompt!: string;

  @ApiProperty({
    required: false,
    type: [CopilotMessageDto],
    description: "Historique de la conversation.",
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CopilotMessageDto)
  history?: CopilotMessageDto[];

  @ApiProperty({
    required: false,
    description:
      "Opportunité sélectionnée pour ancrer la réponse sur ce prospect.",
  })
  @IsOptional()
  @IsObject()
  context?: OpportunityContext;
}
