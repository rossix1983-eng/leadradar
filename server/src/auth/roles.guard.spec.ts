import { ExecutionContext, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RolesGuard } from "./roles.guard";
import { ROLES_KEY } from "./roles.decorator";
import { IS_PUBLIC_KEY } from "./public.decorator";

function ctx(role: string | undefined): ExecutionContext {
  const req = { user: role ? { role } : undefined };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

function guardWith(meta: Record<string, unknown>) {
  const reflector = {
    getAllAndOverride: (key: string) => meta[key],
  } as unknown as Reflector;
  return new RolesGuard(reflector);
}

test("public route is always allowed", () => {
  const guard = guardWith({ [IS_PUBLIC_KEY]: true });
  expect(guard.canActivate(ctx(undefined))).toBe(true);
});

test("route without @Roles allows any authenticated user", () => {
  const guard = guardWith({});
  expect(guard.canActivate(ctx("SDR"))).toBe(true);
});

test("@Roles('admin','manager') allows manager, blocks member", () => {
  const guard = guardWith({ [ROLES_KEY]: ["admin", "manager"] });
  expect(guard.canActivate(ctx("Sales Manager"))).toBe(true);
  expect(() => guard.canActivate(ctx("SDR"))).toThrow(ForbiddenException);
});

test("@Roles('admin') allows admin only", () => {
  const guard = guardWith({ [ROLES_KEY]: ["admin"] });
  expect(guard.canActivate(ctx("Admin"))).toBe(true);
  expect(() => guard.canActivate(ctx("Sales Manager"))).toThrow(ForbiddenException);
});
