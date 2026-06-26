import { Injectable, Logger } from "@nestjs/common";
import { createTransport, type Transporter } from "nodemailer";
import type { Mailer } from "./mailer";

/**
 * Real e-mail delivery over SMTP. Configured for Gmail by default
 * (smtp.gmail.com, port 465). Use a Google account with 2FA enabled and an
 * "app password" — your regular Gmail password will be rejected.
 *
 * Env:
 *   SMTP_HOST   (default smtp.gmail.com)
 *   SMTP_PORT   (default 465)
 *   SMTP_USER   the full Gmail address
 *   SMTP_PASS   the 16-character app password
 *   MAIL_FROM   optional "From" header (defaults to SMTP_USER)
 */
@Injectable()
export class SmtpMailer implements Mailer {
  private readonly logger = new Logger("SmtpMailer");
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor() {
    const host = process.env.SMTP_HOST ?? "smtp.gmail.com";
    const port = Number(process.env.SMTP_PORT ?? 465);
    const user = process.env.SMTP_USER ?? "";
    const pass = process.env.SMTP_PASS ?? "";
    this.from = process.env.MAIL_FROM || user;
    this.transporter = createTransport({
      host,
      port,
      secure: port === 465, // 465 = implicit TLS, 587 = STARTTLS
      auth: { user, pass },
    });
  }

  async sendLink(to: string, subject: string, url: string) {
    const html =
      `<p>Bonjour,</p>` +
      `<p>Cliquez sur le lien ci-dessous&nbsp;:</p>` +
      `<p><a href="${url}" ` +
      `style="display:inline-block;padding:10px 18px;background:#4f46e5;` +
      `color:#fff;border-radius:8px;text-decoration:none">${subject}</a></p>` +
      `<p>Ou copiez ce lien dans votre navigateur&nbsp;:<br>` +
      `<a href="${url}">${url}</a></p>` +
      `<p style="color:#6b7280;font-size:12px">— L'équipe LeadRadar</p>`;
    try {
      await this.transporter.sendMail({
        from: this.from,
        to,
        subject,
        text: `${subject}\n\n${url}`,
        html,
      });
      this.logger.log(`sent to=${to} subject="${subject}"`);
    } catch (err) {
      this.logger.error(
        `failed to send to=${to}: ${err instanceof Error ? err.message : err}`,
      );
      throw err;
    }
    return { url };
  }
}
