import './instrument';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { env } from './common/env';
import { SanitizingLogger } from './common/log-sanitiser';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true, logger: new SanitizingLogger() });
  configureApp(app);
  app.enableShutdownHooks();
  await app.listen(env.port, '0.0.0.0');
  Logger.log(`MedCore API listening on :${env.port} — Swagger at /api/docs`, 'Bootstrap');
}

void bootstrap();
