import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { env } from './common/env';

/** HTTP pipeline shared by main.ts and the integration tests. */
export function configureApp(app: NestExpressApplication) {
  app.set('trust proxy', 1);
  const strictHeaders = helmet();
  const docsHeaders = helmet({ contentSecurityPolicy: false }); // Swagger UI needs inline scripts
  app.use((req: Request, res: Response, next: NextFunction) => (req.path.startsWith('/api/docs') ? docsHeaders : strictHeaders)(req, res, next));
  app.use(cookieParser());
  app.useBodyParser('json', { limit: '1mb' });
  app.enableCors({
    origin: env.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-csrf-token'],
    maxAge: 600,
  });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  const config = new DocumentBuilder()
    .setTitle('MedCore HMS API')
    .setDescription(
      'Multi-tenant hospital management API. All responses use the `{ success, data, message | meta }` envelope; errors use `{ success: false, error: { code, message } }`.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addCookieAuth('at')
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config), { jsonDocumentUrl: 'api/docs-json' });
}
