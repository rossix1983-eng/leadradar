import { Module } from "@nestjs/common";
import { MAILER, DevMailer } from "./mailer";

@Module({
  providers: [{ provide: MAILER, useClass: DevMailer }],
  exports: [MAILER],
})
export class MailModule {}
