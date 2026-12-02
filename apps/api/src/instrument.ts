import * as Sentry from '@sentry/nestjs';
import { sanitize } from './common/log-sanitiser';

// Must be imported before anything else in main.ts so Sentry can instrument modules.
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
    sendDefaultPii: false,
    beforeSend: (event) => sanitize(event) as typeof event,
  });
}
