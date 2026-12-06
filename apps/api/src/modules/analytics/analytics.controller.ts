import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { SEARCH_TYPES, type SearchType } from '@medcore/types';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { CurrentUser, Roles, TenantId, type AuthContext } from '../../common/decorators';
import { AnalyticsService } from './analytics.service';

class RevenueQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsISO8601() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() to?: string;
  @ApiPropertyOptional({ description: 'SUPER_ADMIN only' }) @IsOptional() @IsString() hospitalId?: string;
}

class SearchQueryDto {
  @ApiProperty({ example: 'sharma' }) @IsString() @MaxLength(100) q: string;
  @ApiPropertyOptional({ enum: SEARCH_TYPES, description: 'Filter to one entity type' }) @IsOptional() @IsIn(SEARCH_TYPES) type?: SearchType;
  @ApiPropertyOptional({ type: 'integer', default: 1, minimum: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @ApiPropertyOptional({ type: 'integer', default: 8, minimum: 1, maximum: 50 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit = 8;
  @ApiPropertyOptional() @IsOptional() @IsString() hospitalId?: string;
}

@ApiTags('Analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Roles('SUPER_ADMIN', 'HOSPITAL_ADMIN', 'ACCOUNTANT')
  @Get('revenue')
  @ApiOperation({ summary: 'SA: global (or ?hospitalId) · HA/AC: own hospital' })
  revenue(@TenantId() hospitalId: string | undefined, @Query() q: RevenueQueryDto) {
    const to = q.to ? new Date(q.to) : new Date();
    const from = q.from ? new Date(q.from) : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
    return this.analytics.revenue(hospitalId, from, to);
  }

  @Roles('SUPER_ADMIN', 'HOSPITAL_ADMIN', 'ACCOUNTANT')
  @Get('kpis')
  @ApiOperation({ summary: 'Dashboard KPIs incl. bed occupancy' })
  kpis(@TenantId() hospitalId: string | undefined) {
    return this.analytics.kpis(hospitalId);
  }
}

@ApiTags('Search')
@ApiBearerAuth()
@Controller('search')
export class SearchController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Roles('SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'PHARMACIST', 'ACCOUNTANT')
  @Get()
  search(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string | undefined, @Query() q: SearchQueryDto) {
    return this.analytics.search(hospitalId, user.role, { q: q.q, type: q.type, page: q.page, limit: q.limit });
  }
}
