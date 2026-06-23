import { ValidationPipe, type ArgumentMetadata } from "@nestjs/common";
import { ImportOpportunityDto } from "./opportunities/dto";
import { LoginDto } from "./auth/dto";
import { InviteUserDto } from "./settings/dto";

// Mirror the global pipe configured in main.ts.
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

const meta = (metatype: unknown): ArgumentMetadata =>
  ({ type: "body", metatype }) as ArgumentMetadata;

const validImport = {
  username: "alice",
  platform: "reddit",
  messageExcerpt: "hello",
  sourceUrl: "https://x.com/p/1",
  intentScore: 80,
  urgency: "high",
  conversionProbability: 0.5,
};

describe("global ValidationPipe", () => {
  it("accepts a well-formed import payload", async () => {
    await expect(
      pipe.transform(validImport, meta(ImportOpportunityDto)),
    ).resolves.toMatchObject({ username: "alice", intentScore: 80 });
  });

  it("rejects a missing required field", async () => {
    const { username, ...rest } = validImport;
    void username;
    await expect(pipe.transform(rest, meta(ImportOpportunityDto))).rejects.toThrow();
  });

  it("rejects an out-of-range intent score", async () => {
    await expect(
      pipe.transform({ ...validImport, intentScore: 150 }, meta(ImportOpportunityDto)),
    ).rejects.toThrow();
  });

  it("rejects an unknown property", async () => {
    await expect(
      pipe.transform(
        { ...validImport, evil: "x" },
        meta(ImportOpportunityDto),
      ),
    ).rejects.toThrow();
  });

  it("rejects an invalid email on login", async () => {
    await expect(
      pipe.transform({ email: "not-an-email", password: "x" }, meta(LoginDto)),
    ).rejects.toThrow();
  });

  it("rejects an invalid role on invite", async () => {
    await expect(
      pipe.transform(
        { name: "X", email: "x@y.com", role: "Hacker" },
        meta(InviteUserDto),
      ),
    ).rejects.toThrow();
  });
});
