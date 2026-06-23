// API-key secret generation. The full secret is shown to the user once at
// creation; only the prefix is persisted (the model stores no hash, so keys are
// display/rotation handles rather than verifiable credentials for now).

const PREFIX_LEN = 12;

export function generateApiKeySecret(): string {
  const rand = () => Math.random().toString(36).slice(2, 10);
  return `lr_live_${rand()}${rand()}`;
}

export function apiKeyPrefix(secret: string): string {
  return secret.slice(0, PREFIX_LEN);
}
