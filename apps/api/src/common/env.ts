/* Centralised, validated configuration. Secrets are mandatory in production; development
 * and test fall back to fixed local-only values so the stack boots without a .env file. */
const isProd = process.env.NODE_ENV === 'production';

function secret(name: string, devFallback: string): string {
  const value = process.env[name];
  if (value && value.length >= 16) return value;
  if (isProd) throw new Error(`Missing or too-short (<16 chars) required secret: ${name}`);
  return devFallback;
}

function list(value: string | undefined, fallback: string[]): string[] {
  return value ? value.split(',').map((s) => s.trim()).filter(Boolean) : fallback;
}

function int(name: string, fallback: number): number {
  const raw = process.env[name];
  const n = raw ? Number.parseInt(raw, 10) : fallback;
  if (Number.isNaN(n)) throw new Error(`Env ${name} must be an integer`);
  return n;
}

function load() {
  const webUrl = process.env.WEB_URL ?? 'http://localhost:3000';
  return {
    isProd,
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: int('PORT', 3001),
    databaseUrl: process.env.DATABASE_URL ?? '',
    /** `redis://host:6379` in production; `memory://` runs an in-process Redis for local dev/tests. */
    redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
    /** `bullmq` (default) or `inline` (jobs run in-process; local dev without Redis). */
    queueDriver: (process.env.QUEUE_DRIVER ?? 'bullmq') as 'bullmq' | 'inline',
    workersEnabled: process.env.WORKERS_ENABLED !== 'false',
    jwtAccessSecret: secret('JWT_ACCESS_SECRET', 'dev-access-secret-change-me-0000'),
    jwtRefreshSecret: secret('JWT_REFRESH_SECRET', 'dev-refresh-secret-change-me-000'),
    accessTtlSec: 15 * 60,
    refreshTtlSec: 7 * 24 * 60 * 60,
    pgcryptoKey: secret('PGCRYPTO_KEY', 'dev-pgcrypto-key-change-me-0000'),
    bcryptRounds: int('BCRYPT_ROUNDS', 12),
    webUrl,
    corsOrigins: list(process.env.CORS_ORIGINS, [webUrl]),
    cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : isProd,
    throttle: {
      authLimit: int('THROTTLE_AUTH_LIMIT', 100),
      authTtlMs: 15 * 60 * 1000,
      apiLimit: int('THROTTLE_API_LIMIT', 1000),
      apiTtlMs: 60 * 1000,
    },
    hospitalTz: process.env.HOSPITAL_TZ ?? 'Asia/Kolkata',
    currency: (process.env.CURRENCY ?? 'INR').toUpperCase(),
    email: { resendApiKey: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM ?? 'MedCore HMS <no-reply@medcore.dev>' },
    sms: {
      twilioSid: process.env.TWILIO_ACCOUNT_SID,
      twilioToken: process.env.TWILIO_AUTH_TOKEN,
      from: process.env.TWILIO_FROM_NUMBER,
    },
    stripe: {
      secretKey: process.env.STRIPE_SECRET_KEY,
      webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
    },
    razorpay: {
      keyId: process.env.RAZORPAY_KEY_ID,
      keySecret: process.env.RAZORPAY_KEY_SECRET,
      webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
    },
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackUrl: process.env.GOOGLE_CALLBACK_URL ?? 'http://localhost:3001/api/auth/google/callback',
    },
    storage: {
      s3Bucket: process.env.S3_BUCKET,
      s3Region: process.env.S3_REGION ?? 'ap-south-1',
      s3Endpoint: process.env.S3_ENDPOINT,
      uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
    },
    sentryDsn: process.env.SENTRY_DSN,
    puppeteerExecutablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
  };
}

export type Env = ReturnType<typeof load>;
export const env: Env = load();
