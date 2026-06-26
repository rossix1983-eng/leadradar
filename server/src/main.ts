import "./load-env"; // must run before any module reads process.env
import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Security headers. CSP disabled so the Swagger UI at /api/docs keeps working.
  app.use(helmet({ contentSecurityPolicy: false }));
  app.enableCors({ origin: ["http://localhost:3000"] });

  // Reject unknown/invalid payloads before they reach controllers; strip
  // properties not declared on the DTO.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const config = new DocumentBuilder()
    .setTitle("LeadRadar API")
    .setDescription(
      "API de veille commerciale LeadRadar — authentification, discovery, CRM, copilot, audit.",
    )
    .setVersion("1.0")
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  // Interactive docs at /api/docs, raw spec at /api/docs-json.
  SwaggerModule.setup("api/docs", app, document, {
    jsonDocumentUrl: "api/docs-json",
  });

  const port = process.env.PORT ? Number(process.env.PORT) : 4000;
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`LeadRadar API on http://localhost:${port} (docs: /api/docs)`);
}
bootstrap();
