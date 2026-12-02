import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RoomType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';
import { PASSWORD_RULE } from '../auth/auth.dto';

const lower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const toBool = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const PHONE = /^\+?[1-9]\d{7,14}$/;

export class AddressInput {
  @ApiProperty() @IsString() @MaxLength(200) line1: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) line2?: string;
  @ApiProperty() @IsString() @MaxLength(100) city: string;
  @ApiProperty() @IsString() @MaxLength(100) state: string;
  @ApiProperty() @IsString() @MaxLength(20) postalCode: string;
  @ApiPropertyOptional({ default: 'India' }) @IsOptional() @IsString() @MaxLength(60) country?: string;
}

export class NewAccountInput {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) fullName: string;
  @ApiProperty() @Transform(lower) @IsEmail() email: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) phone?: string;
  @ApiPropertyOptional({ description: 'If omitted, a set-password link is emailed' })
  @IsOptional()
  @Matches(PASSWORD_RULE)
  password?: string;
}

export class CreateHospitalDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(150) name: string;
  @ApiProperty() @Matches(/^[a-z0-9-]{2,60}$/) slug: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) phone?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(lower) @IsEmail() email?: string;
  @ApiPropertyOptional({ type: AddressInput }) @IsOptional() @ValidateNested() @Type(() => AddressInput) address?: AddressInput;
  @ApiProperty({ type: NewAccountInput }) @ValidateNested() @Type(() => NewAccountInput) admin: NewAccountInput;
}

export class VerifyHospitalDto {
  @ApiProperty() @IsBoolean() isVerified: boolean;
}

export class CreateDepartmentDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) description?: string;
}

export class CreateRoomDto {
  @ApiProperty() @IsString() departmentId: string;
  @ApiProperty() @IsString() @MaxLength(20) roomNumber: string;
  @ApiProperty({ enum: RoomType }) @IsEnum(RoomType) type: RoomType;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(10_000_000) dailyRate: number;
}

export class UpdateRoomDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isOccupied?: boolean;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) dailyRate?: number;
  @ApiPropertyOptional({ enum: RoomType }) @IsOptional() @IsEnum(RoomType) type?: RoomType;
}

export class RoomQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: RoomType }) @IsOptional() @IsEnum(RoomType) type?: RoomType;
  @ApiPropertyOptional() @IsOptional() @Transform(toBool) @IsBoolean() occupied?: boolean;
}

export class CreateDoctorDto extends NewAccountInput {
  @ApiProperty({ description: 'Primary department' }) @IsString() departmentId: string;
  @ApiPropertyOptional({ type: [String], description: 'Other departments the doctor also works in' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  additionalDepartmentIds?: string[];
  @ApiProperty() @IsString() @MaxLength(100) specialisation: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) licenseNumber?: string;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000) consultationFee: number;
}

export class UpdateDoctorDto {
  @ApiPropertyOptional() @IsOptional() @IsString() departmentId?: string;
  @ApiPropertyOptional({ type: [String], description: 'Replaces the set of additional departments' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  additionalDepartmentIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) specialisation?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) licenseNumber?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) consultationFee?: number;
}

export class AvailabilityItemDto {
  @ApiProperty({ minimum: 0, maximum: 6 }) @IsInt() @Min(0) @Max(6) dayOfWeek: number;
  @ApiProperty({ example: '09:00' }) @Matches(HHMM) startTime: string;
  @ApiProperty({ example: '13:00' }) @Matches(HHMM) endTime: string;
  @ApiProperty({ default: 30 }) @IsInt() @Min(5) @Max(240) slotDurationMin: number;
}

export class SetAvailabilityDto {
  @ApiProperty({ type: [AvailabilityItemDto] })
  @ValidateNested({ each: true })
  @Type(() => AvailabilityItemDto)
  @ArrayMaxSize(50)
  slots: AvailabilityItemDto[];
}

export class DoctorQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) specialisation?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() departmentId?: string;
}

export class SlotsQueryDto {
  @ApiProperty({ example: '2026-01-31' }) @Matches(/^\d{4}-\d{2}-\d{2}$/) date: string;
  @ApiPropertyOptional() @IsOptional() @IsString() hospitalId?: string;
}
