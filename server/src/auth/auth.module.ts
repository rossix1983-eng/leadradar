import { Module } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { AuthController } from "./auth.controller";
import { MailModule } from "../mail/mail.module";
import { AuditModule } from "../audit/audit.module";

@Module({
  imports: [MailModule, AuditModule],
  providers: [AuthService],
  controllers: [AuthController],
})
export class AuthModule {}
