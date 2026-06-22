import { CopilotService } from "./copilot.service";

// No ANTHROPIC_API_KEY in the test env → deterministic local (mock) path.
test("send returns an assistant message tailored to the prompt", async () => {
  const service = new CopilotService();
  const email = await service.send("Rédige un email d'approche");
  expect(email.role).toBe("assistant");
  expect(email.content).toMatch(/Objet/);
  const objection = await service.send("Comment traiter cette objection ?");
  expect(objection.content).toMatch(/objection/i);
});
