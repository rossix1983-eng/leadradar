import { CopilotService } from "./copilot.service";

test("send returns an assistant message tailored to the prompt", () => {
  const service = new CopilotService();
  const email = service.send("Rédige un email d'approche");
  expect(email.role).toBe("assistant");
  expect(email.content).toMatch(/Objet/);
  const objection = service.send("Comment traiter cette objection ?");
  expect(objection.content).toMatch(/objection/i);
});
