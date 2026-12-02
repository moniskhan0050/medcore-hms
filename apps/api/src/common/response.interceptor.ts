import { CallHandler, ExecutionContext, Injectable, NestInterceptor, StreamableFile } from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import { Paginated, WithMessage } from './pagination';

/** Wraps every JSON response in the standard `{ success, data, message | meta }` envelope. */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();
    return next.handle().pipe(
      map((body: unknown) => {
        if (body instanceof StreamableFile || ctx.switchToHttp().getResponse().headersSent) return body;
        if (body instanceof Paginated) return { success: true, data: body.data, meta: body.meta };
        if (body instanceof WithMessage) return { success: true, data: body.data, message: body.message };
        return { success: true, data: body ?? null, message: 'OK' };
      }),
    );
  }
}
