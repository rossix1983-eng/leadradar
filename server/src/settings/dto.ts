import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsString } from "class-validator";

export class CreateApiKeyDto {
  @ApiProperty({ example: "Production — CRM Sync" })
  @IsString()
  @IsNotEmpty()
  label!: string;
}

export class SetWebhookActiveDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  active!: boolean;
}

const ROLES = ["Admin", "Sales Manager", "SDR", "RevOps Analyst"];
const STATUSES = ["active", "invited", "disabled"];

export class InviteUserDto {
  @ApiProperty({ example: "Camille Martin" })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: "camille@entreprise.com" })
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: ROLES, example: "SDR" })
  @IsIn(ROLES)
  role!: string;
}

export class SetUserRoleDto {
  @ApiProperty({ enum: ROLES, example: "Sales Manager" })
  @IsIn(ROLES)
  role!: string;
}

export class SetUserStatusDto {
  @ApiProperty({ enum: STATUSES, example: "disabled" })
  @IsIn(STATUSES)
  status!: string;
}
