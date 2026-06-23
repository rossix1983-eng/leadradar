import { ApiProperty } from "@nestjs/swagger";

export class CreateApiKeyDto {
  @ApiProperty({ example: "Production — CRM Sync" })
  label!: string;
}

export class SetWebhookActiveDto {
  @ApiProperty({ example: true })
  active!: boolean;
}

const ROLES = ["Admin", "Sales Manager", "SDR", "RevOps Analyst"];
const STATUSES = ["active", "invited", "disabled"];

export class InviteUserDto {
  @ApiProperty({ example: "Camille Martin" })
  name!: string;

  @ApiProperty({ example: "camille@entreprise.com" })
  email!: string;

  @ApiProperty({ enum: ROLES, example: "SDR" })
  role!: string;
}

export class SetUserRoleDto {
  @ApiProperty({ enum: ROLES, example: "Sales Manager" })
  role!: string;
}

export class SetUserStatusDto {
  @ApiProperty({ enum: STATUSES, example: "disabled" })
  status!: string;
}
