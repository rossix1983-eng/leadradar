import { Module } from "@nestjs/common";
import { MAILER, DevMailer } from "./mailer";
import { SmtpMailer } from "./smtp.mailer";

// Real SMTP delivery when credentials are present; otherwise log links to the
// console (DevMailer). Decided in a factory (not a top-level const) so it reads
// process.env after load-env has populated it from server/.env.
@Module({
  providers: [
    {
      provide: MAILER,
      useFactory: () =>
        process.env.SMTP_USER && process.env.SMTP_PASS
          ? new SmtpMailer()
          : new DevMailer(),
    },
  ],
  exports: [MAILER],
})
export class MailModule {}
