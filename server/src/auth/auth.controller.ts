import { Body, Controller, Get, Post, Req } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { Public } from "./public.decorator";

interface AuthedRequest {
  user?: { sub: string };
}

@Controller("auth")
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Public()
  @Post("login")
  login(@Body() body: { email: string; password: string }) {
    return this.service.login(body.email, body.password);
  }

  @Public()
  @Post("register")
  register(@Body() body: { name: string; email: string; password: string }) {
    return this.service.register(body.name, body.email, body.password);
  }

  @Get("me")
  me(@Req() req: AuthedRequest) {
    return this.service.me(req.user!.sub);
  }
}
