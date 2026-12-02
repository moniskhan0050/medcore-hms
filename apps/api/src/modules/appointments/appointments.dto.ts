import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AppointmentStatus } from '@prisma/client';
import { IsBoolean, IsEnum, IsISO8601, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';

export class CreateAppointmentDto {
  @ApiProperty() @IsString() doctorId: string;
  @ApiProperty({ example: '2026-01-31T04:30:00.000Z' }) @IsISO8601({ strict: true }) scheduledAt: string;
  @ApiPropertyOptional({ description: 'Receptionist-only override: skips slot rules and alerts the doctor instantly' })
  @IsOptional()
  @IsBoolean()
  isEmergency?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @ApiPropertyOptional({ description: 'Required for receptionists; patients always book for themselves' })
  @IsOptional()
  @IsString()
  patientId?: string;
  @ApiPropertyOptional({ description: "One of the doctor's departments; defaults to their primary department" })
  @IsOptional()
  @IsString()
  departmentId?: string;
}

export class UpdateAppointmentStatusDto {
  @ApiProperty({ enum: AppointmentStatus }) @IsEnum(AppointmentStatus) status: AppointmentStatus;
}

export class AppointmentQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AppointmentStatus }) @IsOptional() @IsEnum(AppointmentStatus) status?: AppointmentStatus;
  @ApiPropertyOptional({ example: '2026-01-31' }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) date?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() doctorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() patientId?: string;
  @ApiPropertyOptional({ description: 'upcoming | past' }) @IsOptional() @Matches(/^(upcoming|past)$/) when?: 'upcoming' | 'past';
}
