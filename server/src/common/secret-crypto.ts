import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "crypto";

// Derive a stable 32-byte key from SECRETS_KEY (preferred) or JWT_SECRET (dev).
function masterKey(): Buffer {
  const source = process.env.SECRETS_KEY ?? process.env.JWT_SECRET;
  if (!source) {
    throw new Error(
      "SECRETS_KEY (or JWT_SECRET) must be set to encrypt integration secrets",
    );
  }
  if (!process.env.SECRETS_KEY) {
    // eslint-disable-next-line no-console
    console.warn(
      "[secret-crypto] SECRETS_KEY not set — deriving key from JWT_SECRET (dev only).",
    );
  }
  return scryptSync(source, "leadradar-integration-secrets", 32);
}

const b64url = (b: Buffer) => b.toString("base64url");
const fromB64 = (s: string) => Buffer.from(s, "base64url");

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", masterKey(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${b64url(iv)}:${b64url(tag)}:${b64url(ct)}`;
}

export function decryptSecret(enc: string): string {
  const [ivB64, tagB64, ctB64] = enc.split(":");
  if (!ivB64 || !tagB64 || !ctB64) throw new Error("malformed ciphertext");
  const decipher = createDecipheriv("aes-256-gcm", masterKey(), fromB64(ivB64));
  decipher.setAuthTag(fromB64(tagB64));
  return Buffer.concat([
    decipher.update(fromB64(ctB64)),
    decipher.final(),
  ]).toString("utf8");
}
