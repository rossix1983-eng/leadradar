import { Injectable, Logger } from "@nestjs/common";

export const MAILER = "MAILER";

export interface Mailer {
  sendLink(to: string, subject: string, url: string): Promise<{ url: string }>;
}

@Injectable()
export class DevMailer implements Mailer {
  private readonly logger = new Logger("DevMailer");

  async sendLink(to: string, subject: string, url: string) {
    this.logger.log(`to=${to} subject="${subject}" url=${url}`);
    return { url };
  }
}
