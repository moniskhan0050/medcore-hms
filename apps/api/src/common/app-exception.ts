import { HttpException, HttpStatus } from '@nestjs/common';
import type { ErrorCode } from '@medcore/types';

/** Domain error carrying a stable machine-readable code for the API envelope. */
export class AppException extends HttpException {
  constructor(
    public readonly code: ErrorCode | string,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    public readonly details?: unknown,
  ) {
    super({ code, message, details }, status);
  }
}

export const notFound = (entity: string) => new AppException('NOT_FOUND', `${entity} not found`, HttpStatus.NOT_FOUND);
export const forbidden = (message = 'You do not have access to this resource') =>
  new AppException('FORBIDDEN', message, HttpStatus.FORBIDDEN);
