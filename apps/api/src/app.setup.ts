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
  // Anyone opening the bare API URL lands on the docs instead of a 404.
  app.use((req: Request, res: Response, next: NextFunction) => (['/', '/api', '/api/'].includes(req.path) ? res.redirect('/api/docs') : next()));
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
      [
        'Multi-tenant hospital management API: NestJS 11 · Prisma · PostgreSQL 16 · Redis · BullMQ · Socket.IO.',
        '',
        '**Try it in 30 seconds**',
        '1. Open **Auth → POST /api/auth/login**, click *Try it out*, then *Execute* (demo credentials are prefilled).',
        '2. The returned access token is applied to every endpoint automatically (the padlocks close).',
        '3. Call anything, e.g. **Patients → GET /api/patients**, **Analytics → GET /api/analytics/kpis**, **Pharmacy → GET /api/pharmacy/expiring**.',
        '',
        'Password for every demo account: `MedCore@123`. Accounts: `admin@citycare.dev` (hospital admin), `doctor1@citycare.dev`, `nurse@citycare.dev`, `reception@citycare.dev`, `lab@citycare.dev`, `pharmacy@citycare.dev`, `accounts@citycare.dev`, `patient1@citycare.dev`, `superadmin@medcore.dev`. Each role only reaches what its permissions allow, so a 403 means the RBAC guard is doing its job.',
        '',
        'Every response uses the `{ success, data, message | meta }` envelope; errors use `{ success: false, error: { code, message } }`. Access tokens last 15 minutes: log in again when you get a 401.',
      ].join('\n'),
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addCookieAuth('at')
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config), {
    jsonDocumentUrl: 'api/docs-json',
    customSiteTitle: 'MedCore HMS API',
    swaggerOptions: {
      persistAuthorization: true,
      filter: true,
      displayRequestDuration: true,
      // Runs in the browser (serialised by @nestjs/swagger): apply the token from a successful login.
      responseInterceptor: (res: { ok: boolean; url: string; body?: { data?: { accessToken?: string } } }) => {
        const token = res.ok && res.url.endsWith('/api/auth/login') ? res.body?.data?.accessToken : undefined;
        if (token) (globalThis as unknown as { ui: { preauthorizeApiKey(name: string, value: string): void } }).ui.preauthorizeApiKey('bearer', token);
        return res;
      },
    },
  });
}
