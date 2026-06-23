import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { AuthService } from "./auth.service";
import {
  LoginDto,
  RegisterDto,
  CodeDto,
  EmailDto,
  ResetPasswordDto,
  TokenDto,
} from "./dto";
import { Public } from "./public.decorator";
import {
  providerConfig,
  signState,
  verifyState,
  devIdentity,
  type Provider,
  type OAuthIdentity,
} from "./oauth";

interface AuthedRequest {
  user?: { sub: string };
  ip?: string;
}

// Minimal response shape (avoids a hard dependency on @types/express).
interface RedirectResponse {
  redirect(url: string): void;
}

const SECRET = process.env.JWT_SECRET ?? "dev-only-change-me";
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const API_URL = process.env.API_URL ?? "http://localhost:4000";

@ApiTags("Authentification")
@Controller("auth")
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Public()
  @Post("login")
  // Stricter anti-brute-force limit: 10 attempts per minute per IP.
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: "Connexion par email / mot de passe (+ 2FA)" })
  login(@Req() req: AuthedRequest, @Body() body: LoginDto) {
    return this.service.login(body.email, body.password, body.code, req.ip);
  }

  @Post("2fa/setup")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Initialiser la double authentification (TOTP)" })
  setup2fa(@Req() req: AuthedRequest) {
    return this.service.setup2fa(req.user!.sub);
  }

  @Post("2fa/enable")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Activer la 2FA avec un code de vérification" })
  enable2fa(@Req() req: AuthedRequest, @Body() body: CodeDto) {
    return this.service.enable2fa(req.user!.sub, body.code);
  }

  @Post("2fa/disable")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Désactiver la 2FA" })
  disable2fa(@Req() req: AuthedRequest, @Body() body: CodeDto) {
    return this.service.disable2fa(req.user!.sub, body.code);
  }

  @Public()
  @Post("register")
  @ApiOperation({ summary: "Créer un compte" })
  register(@Body() body: RegisterDto) {
    return this.service.register(body.name, body.email, body.password);
  }

  @Get("me")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Profil de l'utilisateur authentifié" })
  me(@Req() req: AuthedRequest) {
    return this.service.me(req.user!.sub);
  }

  @Public()
  @Post("forgot-password")
  @ApiOperation({ summary: "Demander un email de réinitialisation" })
  forgotPassword(@Body() body: EmailDto) {
    return this.service.forgotPassword(body.email);
  }

  @Public()
  @Post("reset-password")
  @ApiOperation({ summary: "Réinitialiser le mot de passe via un token" })
  resetPassword(@Body() body: ResetPasswordDto) {
    return this.service.resetPassword(body.token, body.password);
  }

  @Public()
  @Post("verify-email")
  @ApiOperation({ summary: "Vérifier l'adresse email via un token" })
  verifyEmail(@Body() body: TokenDto) {
    return this.service.verifyEmail(body.token);
  }

  @Public()
  @Post("resend-verification")
  @ApiOperation({ summary: "Renvoyer l'email de vérification" })
  resendVerification(@Body() body: EmailDto) {
    return this.service.resendVerification(body.email);
  }

  @Public()
  @Get("oauth/:provider")
  @ApiOperation({ summary: "Démarrer le flux OAuth (Google / Microsoft)" })
  start(@Param("provider") provider: Provider, @Res() res: RedirectResponse) {
    const redirectUri = `${API_URL}/auth/oauth/${provider}/callback`;
    const cfg = providerConfig(provider);
    if (!cfg) {
      // Dev mode: skip the provider; carry a deterministic identity in the state.
      const state = signState(provider, devIdentity(provider), SECRET);
      return res.redirect(`${redirectUri}?code=dev&state=${state}`);
    }
    const state = signState(provider, null, SECRET);
    const url =
      `${cfg.authorizeUrl}?client_id=${encodeURIComponent(cfg.clientId)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=code&scope=${encodeURIComponent(cfg.scope)}` +
      `&state=${state}`;
    return res.redirect(url);
  }

  @Public()
  @Get("oauth/:provider/callback")
  @ApiOperation({ summary: "Callback OAuth — échange du code et redirection" })
  async callback(
    @Param("provider") provider: Provider,
    @Query("code") code: string,
    @Query("state") state: string,
    @Res() res: RedirectResponse,
  ) {
    const parsed = verifyState(state, SECRET);
    if (!parsed || parsed.provider !== provider) {
      return res.redirect(`${APP_URL}/login?error=oauth`);
    }
    try {
      const identity: OAuthIdentity = parsed.dev
        ? parsed.dev
        : await this.exchange(provider, code);
      const { accessToken } = await this.service.oauthFindOrCreate(identity);
      return res.redirect(`${APP_URL}/auth/callback?token=${accessToken}`);
    } catch {
      return res.redirect(`${APP_URL}/login?error=oauth`);
    }
  }

  private async exchange(
    provider: Provider,
    code: string,
  ): Promise<OAuthIdentity> {
    const cfg = providerConfig(provider);
    if (!cfg) throw new Error("provider not configured");
    const redirectUri = `${API_URL}/auth/oauth/${provider}/callback`;
    const tokenRes = await fetch(cfg.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    });
    if (!tokenRes.ok) throw new Error("token exchange failed");
    const tokens = (await tokenRes.json()) as { access_token: string };
    const infoRes = await fetch(cfg.userInfoUrl, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!infoRes.ok) throw new Error("userinfo failed");
    const info = (await infoRes.json()) as { email: string; name?: string };
    return { email: info.email, name: info.name ?? info.email };
  }
}
