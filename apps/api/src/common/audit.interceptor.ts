import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { mergeMap, type Observable } from 'rxjs';
import type { AppRequest } from './decorators';
import { sanitize } from './log-sanitiser';
import { Paginated, WithMessage } from './pagination';
import { PrismaService } from './prisma.service';

const ACTION: Record<string, string> = { POST: 'CREATE', PUT: 'UPDATE', PATCH: 'UPDATE', DELETE: 'DELETE' };

/** Writes an AuditLog row (userId, hospitalId, IP) for every successful authenticated create/update/delete. */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Audit');

  constructor(private readonly prisma: PrismaService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const action = ACTION[req.method];
    if (!action || !req.user) return next.handle();
    const user = req.user;

    return next.handle().pipe(
      mergeMap(async (body: unknown) => {
        const data = body instanceof WithMessage ? body.data : body instanceof Paginated ? null : body;
        const entityId =
          (data && typeof data === 'object' && 'id' in data && typeof data.id === 'string' && data.id) ||
          (Object.values(req.params ?? {})[0] as string | undefined) ||
          'n/a';
        try {
          await this.prisma.auditLog.create({
            data: {
              userId: user.id,
              hospitalId: req.tenantId ?? user.hospitalId,
              action,
              entityType: ctx.getClass().name.replace(/Controller$/, ''),
              entityId,
              ipAddress: req.ip ?? null,
              metadata: { method: req.method, path: req.route?.path ?? req.path, body: sanitize(req.body) } as Prisma.InputJsonValue,
            },
          });
        } catch (err) {
          this.logger.error('Failed to write audit log', sanitize(err) as string);
        }
        return body;
      }),
    );
  }
}
