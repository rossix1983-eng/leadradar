import { ApiProperty } from "@nestjs/swagger";
import { IsArray, IsIn, IsOptional, IsString } from "class-validator";

export class AnalyzeDto {
  @ApiProperty({
    required: false,
    example: "https://acme.io",
    description: "URL de l'offre (produit, SaaS, service, boutique Shopify).",
  })
  @IsOptional()
  @IsString()
  url?: string;

  @ApiProperty({
    required: false,
    description: "Description libre de l'offre, si pas d'URL.",
  })
  @IsOptional()
  @IsString()
  description?: string;
}

export class ScanDto {
  @ApiProperty({ required: false, example: "https://acme.io" })
  @IsOptional()
  @IsString()
  url?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    required: false,
    type: [String],
    example: ["alternative crm", "meilleur outil prospection"],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  keywords?: string[];
}

export class ScheduleDto {
  @ApiProperty({
    nullable: true,
    enum: ["daily", "weekly"],
    description: "Cadence du scan récurrent ; null pour désactiver.",
  })
  @IsOptional()
  @IsIn(["daily", "weekly"])
  cadence!: string | null;
}
