import {
  Injectable,
  UnauthorizedException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { hashPassword, verifyPassword, signJwt } from "./crypto.util";
import { tierForRole } from "./roles";

const SECRET = process.env.JWT_SECRET ?? "dev-only-change-me";
const WEEK = 7 * 24 * 60 * 60;
const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

function publicUser(u: {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarUrl: string | null;
  status: string;
}) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    avatarUrl: u.avatarUrl ?? undefined,
    status: u.status,
  };
}

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async login(email: string, password: string) {
    const user = await this.prisma.user.findFirst({ where: { email } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException("Identifiants invalides");
    }
    const accessToken = signJwt(
      { sub: user.id, email: user.email, role: user.role },
      SECRET,
      WEEK,
    );
    return { accessToken, user: publicUser(user) };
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
}
