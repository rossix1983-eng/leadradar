import { ApiProperty } from "@nestjs/swagger";

export class LoginDto {
  @ApiProperty({ example: "vous@entreprise.com" })
  email!: string;

  @ApiProperty({ example: "••••••••" })
  password!: string;

  @ApiProperty({ required: false, description: "Code 2FA (TOTP) si activé." })
  code?: string;
}

export class RegisterDto {
  @ApiProperty({ example: "Camille Martin" })
  name!: string;

  @ApiProperty({ example: "vous@entreprise.com" })
  email!: string;

  @ApiProperty({ example: "••••••••" })
  password!: string;
}

export class CodeDto {
  @ApiProperty({ example: "123456", description: "Code TOTP à 6 chiffres." })
  code!: string;
}

export class EmailDto {
  @ApiProperty({ example: "vous@entreprise.com" })
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: "Token reçu par email." })
  token!: string;

  @ApiProperty({ example: "••••••••" })
  password!: string;
}

export class TokenDto {
  @ApiProperty({ description: "Token de vérification reçu par email." })
  token!: string;
}
