import { ApiProperty } from "@nestjs/swagger";

export class CreateApiKeyDto {
  @ApiProperty({ example: "Production — CRM Sync" })
  label!: string;
}

export class SetWebhookActiveDto {
  @ApiProperty({ example: true })
  active!: boolean;
}
