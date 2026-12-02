import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import type { AppRequest } from './decorators';
import { sanitize } from './log-sanitiser';

/** Access log line per request with the query string sanitised (no tokens/OTPs ever reach logs). */
@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: AppRequest, res: Response, next: NextFunction) {
    const started = Date.now();
    res.on('finish', () => {
      if (process.env.NODE_ENV === 'test') return;
      const query = Object.keys(req.query ?? {}).length ? ` ${JSON.stringify(sanitize(req.query))}` : '';
      this.logger.log(`${req.method} ${req.path}${query} ${res.statusCode} ${Date.now() - started}ms user=${req.user?.id ?? '-'}`);
    });
    next();
  }
}
