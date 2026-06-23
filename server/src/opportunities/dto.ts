import { ApiProperty } from "@nestjs/swagger";
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from "class-validator";

const STAGES = [
  "new",
  "contacted",
  "qualified",
  "demo",
  "negotiation",
  "won",
  "lost",
];

export class ImportOpportunityDto {
  @ApiProperty({ example: "growthhacker_42" })
  @IsString()
  @IsNotEmpty()
  username!: string;

  @ApiProperty({ example: "reddit" })
  @IsString()
  @IsNotEmpty()
  platform!: string;

  @ApiProperty({ example: "On cherche une alternative à notre CRM actuel…" })
  @IsString()
  messageExcerpt!: string;

  @ApiProperty({ example: "https://reddit.com/r/sales/comments/abc" })
  @IsString()
  @IsNotEmpty()
  sourceUrl!: string;

  @ApiProperty({ example: 87, minimum: 0, maximum: 100 })
  @IsInt()
  @Min(0)
  @Max(100)
  intentScore!: number;

  @ApiProperty({ example: "high", enum: ["low", "medium", "high"] })
  @IsIn(["low", "medium", "high"])
  urgency!: string;

  @ApiProperty({ required: false, format: "date-time" })
  @IsOptional()
  @IsString()
  detectedAt?: string;

  @ApiProperty({ example: 0.72, minimum: 0, maximum: 1 })
  @IsNumber()
  @Min(0)
  @Max(1)
  conversionProbability!: number;

  @ApiProperty({ required: false, type: [String], example: ["crm", "b2b"] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class UpdateStageDto {
  @ApiProperty({ example: "qualified", enum: STAGES })
  @IsIn(STAGES)
  stage!: string;
}

export class AddNoteDto {
  @ApiProperty({ example: "Relancé par email, attend une démo." })
  @IsString()
  @IsNotEmpty()
  body!: string;
}

export class AddTaskDto {
  @ApiProperty({ example: "Préparer la démonstration" })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty({ format: "date-time", example: "2026-07-01T09:00:00.000Z" })
  @IsString()
  @IsNotEmpty()
  dueDate!: string;
}

export class SetTaskDoneDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  done!: boolean;
}
