import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { PaginationMeta } from '@medcore/types';

export class PaginationQueryDto {
  // Explicit type: an unannotated `= 1` reflects as Object, which breaks Swagger's "Try it out".
  @ApiPropertyOptional({ type: 'integer', default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ type: 'integer', default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ description: 'SUPER_ADMIN only; other roles are pinned to their own hospital by TenantGuard' })
  @IsOptional()
  @IsString()
  hospitalId?: string;
}

/** Marker returned by handlers so the response interceptor emits `{ success, data, meta }`. */
export class Paginated<T> {
  constructor(
    public readonly data: T[],
    public readonly meta: PaginationMeta,
  ) {}

  static of<T>(data: T[], total: number, q: { page: number; limit: number }) {
    return new Paginated(data, { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) });
  }
}

/** Marker for `{ success, data, message }` with a custom message. */
export class WithMessage<T> {
  constructor(
    public readonly data: T,
    public readonly message: string,
  ) {}
}

export const skipTake = (q: { page: number; limit: number }) => ({ skip: (q.page - 1) * q.limit, take: q.limit });
