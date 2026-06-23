import { ApiProperty } from "@nestjs/swagger";

export class AnalyzeDto {
  @ApiProperty({
    required: false,
    example: "https://acme.io",
    description: "URL de l'offre (produit, SaaS, service, boutique Shopify).",
  })
  url?: string;

  @ApiProperty({
    required: false,
    description: "Description libre de l'offre, si pas d'URL.",
  })
  description?: string;
}

export class ScanDto {
  @ApiProperty({ required: false, example: "https://acme.io" })
  url?: string;

  @ApiProperty({ required: false })
  description?: string;

  @ApiProperty({
    required: false,
    type: [String],
    example: ["alternative crm", "meilleur outil prospection"],
  })
  keywords?: string[];
}

export class ScheduleDto {
  @ApiProperty({
    nullable: true,
    enum: ["daily", "weekly"],
    description: "Cadence du scan récurrent ; null pour désactiver.",
  })
  cadence!: string | null;
}
