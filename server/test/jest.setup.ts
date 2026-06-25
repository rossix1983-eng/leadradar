// Test-environment defaults. Provides a deterministic master key so the
// secret-crypto utility (and anything that encrypts integration secrets) works
// under `jest` without relying on a developer's shell environment.
process.env.SECRETS_KEY = process.env.SECRETS_KEY ?? "test-secrets-key";
process.env.JWT_SECRET = process.env.JWT_SECRET ?? "test-jwt-secret";
