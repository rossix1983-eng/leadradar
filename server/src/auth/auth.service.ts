import {
  Inject,
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { hashPassword, verifyPassword, signJwt } from "./crypto.util";
import { signPurposeToken, verifyPurposeToken } from "./tokens";
import { tierForRole } from "./roles";
import { generateSecret, otpauthUri, verifyTotp } from "./totp";
import { MAILER, type Mailer } from "../mail/mailer";
import { AuditService } from "../audit/audit.service";

const SECRET = process.env.JWT_SECRET ?? "dev-only-change-me";
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const WEEK = 7 * 24 * 60 * 60;
const HOUR = 60 * 60;
const DAY = 24 * 60 * 60;
const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

function publicUser(u: {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarUrl: string | null;
  status: string;
  totpEnabled?: boolean;
}) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    avatarUrl: u.avatarUrl ?? undefined,
    status: u.status,
    twoFactorEnabled: u.totpEnabled ?? false,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(MAILER) private readonly mailer: Mailer,
    private readonly audit: AuditService,
  ) {}

  async login(email: string, password: string, code?: string, ip?: string) {
    const user = await this.prisma.user.findFirst({ where: { email } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      await this.audit.record("auth.login_failed", { detail: email, ip });
      throw new UnauthorizedException("Identifiants invalides");
    }
    if (user.totpEnabled) {
      // Password is valid but a second factor is required.
      if (!code) return { requires2fa: true as const };
      if (!user.totpSecret || !verifyTotp(user.totpSecret, code)) {
        await this.audit.record("auth.login_2fa_failed", {
          userId: user.id,
          ip,
        });
        throw new UnauthorizedException("Code d'authentification invalide");
      }
    }
    const accessToken = signJwt(
      { sub: user.id, email: user.email, role: user.role },
      SECRET,
      WEEK,
    );
    await this.audit.record("auth.login", { userId: user.id, ip });
    return { accessToken, user: publicUser(user) };
  }

  async setup2fa(
    userId: string,
  ): Promise<{ secret: string; otpauthUri: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    const secret = generateSecret();
    // Store the pending secret; 2FA stays disabled until a code is confirmed.
    await this.prisma.user.update({
      where: { id: userId },
      data: { totpSecret: secret, totpEnabled: false },
    });
    return {
      secret,
      otpauthUri: otpauthUri(secret, user.email, "LeadRadar"),
    };
  }

  async enable2fa(userId: string, code: string): Promise<{ ok: true }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.totpSecret) {
      throw new BadRequestException("Configurez d'abord la 2FA");
    }
    if (!verifyTotp(user.totpSecret, code)) {
      throw new BadRequestException("Code d'authentification invalide");
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { totpEnabled: true },
    });
    await this.audit.record("auth.2fa_enabled", { userId });
    return { ok: true };
  }

  async disable2fa(userId: string, code: string): Promise<{ ok: true }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    if (
      user.totpEnabled &&
      (!user.totpSecret || !verifyTotp(user.totpSecret, code))
    ) {
      throw new BadRequestException("Code d'authentification invalide");
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { totpEnabled: false, totpSecret: null },
    });
    await this.audit.record("auth.2fa_disabled", { userId });
    return { ok: true };
  }

  async register(name: string, email: string, password: string) {
    const existing = await this.prisma.user.findFirst({ where: { email } });
    if (existing) throw new ConflictException("Email déjà utilisé");
    const user = await this.prisma.user.create({
      data: {
        id: newId("usr"),
        name,
        email,
        role: "Admin",
        status: "active",
        passwordHash: hashPassword(password),
      },
    });
    const verifyToken = signPurposeToken(user.id, "verify", DAY, SECRET);
    await this.mailer.sendLink(
      user.email,
      "Vérifiez votre adresse email",
      `${APP_URL}/verify-email?token=${verifyToken}`,
    );
    const accessToken = signJwt(
      { sub: user.id, email: user.email, role: user.role },
      SECRET,
      WEEK,
    );
    return { accessToken, user: publicUser(user) };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    return { ...publicUser(user), tier: tierForRole(user.role) };
  }

  async forgotPassword(email: string): Promise<{ ok: true; devUrl?: string }> {
    const user = await this.prisma.user.findFirst({ where: { email } });
    if (!user) return { ok: true };
    const token = signPurposeToken(user.id, "reset", HOUR, SECRET);
    const sent = await this.mailer.sendLink(
      user.email,
      "Réinitialisation de votre mot de passe",
      `${APP_URL}/reset-password?token=${token}`,
    );
    return { ok: true, devUrl: sent.url };
  }

  async resetPassword(token: string, password: string): Promise<{ ok: true }> {
    const userId = verifyPurposeToken(token, "reset", SECRET);
    if (!userId) throw new BadRequestException("Lien invalide ou expiré");
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: hashPassword(password) },
    });
    await this.audit.record("auth.password_reset", { userId });
    return { ok: true };
  }

  async verifyEmail(token: string): Promise<{ ok: true }> {
    const userId = verifyPurposeToken(token, "verify", SECRET);
    if (!userId) throw new BadRequestException("Lien invalide ou expiré");
    await this.prisma.user.update({
      where: { id: userId },
      data: { emailVerified: true },
    });
    return { ok: true };
  }

  async resendVerification(
    email: string,
  ): Promise<{ ok: true; devUrl?: string }> {
    const user = await this.prisma.user.findFirst({ where: { email } });
    if (!user) return { ok: true };
    const token = signPurposeToken(user.id, "verify", DAY, SECRET);
    const sent = await this.mailer.sendLink(
      user.email,
      "Vérifiez votre adresse email",
      `${APP_URL}/verify-email?token=${token}`,
    );
    return { ok: true, devUrl: sent.url };
  }

  private tokenForUser(u: {
    id: string;
    email: string;
    role: string;
  }): string {
    return signJwt({ sub: u.id, email: u.email, role: u.role }, SECRET, WEEK);
  }

  async oauthFindOrCreate(identity: {
    email: string;
    name: string;
  }): Promise<{ accessToken: string }> {
    let user = await this.prisma.user.findFirst({
      where: { email: identity.email },
    });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          id: newId("usr"),
          name: identity.name,
          email: identity.email,
          role: "SDR",
          status: "active",
          passwordHash: "",
          emailVerified: true,
        },
      });
    }
    return { accessToken: this.tokenForUser(user) };
  }
}
