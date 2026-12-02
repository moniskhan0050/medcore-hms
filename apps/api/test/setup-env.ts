import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Runs before any app module is imported, so src/common/env.ts sees these values.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = readFileSync(join(__dirname, '.db-url'), 'utf8').trim();
process.env.REDIS_URL = 'memory://';
process.env.QUEUE_DRIVER = 'inline';
process.env.WORKERS_ENABLED = 'false';
process.env.THROTTLE_AUTH_LIMIT = '100000';
process.env.THROTTLE_API_LIMIT = '100000';
process.env.UPLOAD_DIR = join(__dirname, '..', 'uploads-test');
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_integration_test_only';
process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_webhook_integration_test_only';
