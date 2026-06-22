import { signJwt, verifyJwt } from "./crypto.util";

type Purpose = "reset" | "verify";

export function signPurposeToken(
  userId: string,
  purpose: Purpose,
  ttlSec: number,
  secret: string,
): string {
  return signJwt({ sub: userId, purpose }, secret, ttlSec);
}

export function verifyPurposeToken(
  token: string,
  purpose: Purpose,
  secret: string,
): string | null {
  const payload = verifyJwt(token, secret);
  if (!payload || payload.purpose !== purpose) return null;
  return typeof payload.sub === "string" ? payload.sub : null;
}
