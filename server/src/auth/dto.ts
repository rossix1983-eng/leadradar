import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsNotEmpty, IsOptional, IsString } from "class-validator";

export class LoginDto {
  @ApiProperty({ example: "vous@entreprise.com" })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: "••••••••" })
  @IsString()
  @IsNotEmpty()
  password!: string;

  @ApiProperty({ required: false, description: "Code 2FA (TOTP) si activé." })
  @IsOptional()
  @IsString()
  code?: string;
}

export class RegisterDto {
  @ApiProperty({ example: "Camille Martin" })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: "vous@entreprise.com" })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: "••••••••" })
  @IsString()
  @IsNotEmpty()
  password!: string;
}

export class CodeDto {
  @ApiProperty({ example: "123456", description: "Code TOTP à 6 chiffres." })
  @IsString()
  @IsNotEmpty()
  code!: string;
}

export class EmailDto {
  @ApiProperty({ example: "vous@entreprise.com" })
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: "Token reçu par email." })
  @IsString()
  @IsNotEmpty()
  token!: string;

  @ApiProperty({ example: "••••••••" })
  @IsString()
  @IsNotEmpty()
  password!: string;
}

export class TokenDto {
  @ApiProperty({ description: "Token de vérification reçu par email." })
  @IsString()
  @IsNotEmpty()
  token!: string;
}
