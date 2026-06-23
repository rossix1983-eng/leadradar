import { ApiProperty } from "@nestjs/swagger";

export class ImportOpportunityDto {
  @ApiProperty({ example: "growthhacker_42" })
  username!: string;

  @ApiProperty({ example: "reddit" })
  platform!: string;

  @ApiProperty({ example: "On cherche une alternative à notre CRM actuel…" })
  messageExcerpt!: string;

  @ApiProperty({ example: "https://reddit.com/r/sales/comments/abc" })
  sourceUrl!: string;

  @ApiProperty({ example: 87, minimum: 0, maximum: 100 })
  intentScore!: number;

  @ApiProperty({ example: "high", enum: ["low", "medium", "high"] })
  urgency!: string;

  @ApiProperty({ required: false, format: "date-time" })
  detectedAt?: string;

  @ApiProperty({ example: 0.72, minimum: 0, maximum: 1 })
  conversionProbability!: number;

  @ApiProperty({ required: false, type: [String], example: ["crm", "b2b"] })
  tags?: string[];
}

export class UpdateStageDto {
  @ApiProperty({
    example: "qualified",
    enum: [
      "new",
      "contacted",
      "qualified",
      "demo",
      "negotiation",
      "won",
      "lost",
    ],
  })
  stage!: string;
}

export class AddNoteDto {
  @ApiProperty({ example: "Relancé par email, attend une démo." })
  body!: string;
}

export class AddTaskDto {
  @ApiProperty({ example: "Préparer la démonstration" })
  title!: string;

  @ApiProperty({ format: "date-time", example: "2026-07-01T09:00:00.000Z" })
  dueDate!: string;
}

export class SetTaskDoneDto {
  @ApiProperty({ example: true })
  done!: boolean;
}
