import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean, IsObject, IsOptional } from "class-validator";

export class SaveIntegrationDto {
  @ApiProperty({ description: "Activer ce connecteur" })
  @IsBoolean()
  enabled!: boolean;

  @ApiProperty({
    description: "Identifiants secrets (chiffrés au repos)",
    type: Object,
  })
  @IsObject()
  secrets!: Record<string, string>;

  @ApiProperty({ required: false, description: "Métadonnées non sensibles" })
  @IsOptional()
  @IsObject()
  meta?: Record<string, unknown>;
}
