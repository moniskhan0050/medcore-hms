import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';
import { AddressInput, NewAccountInput } from '../hospitals/hospitals.dto';

export const CREATABLE_STAFF_ROLES = ['HOSPITAL_ADMIN', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'PHARMACIST', 'ACCOUNTANT'] as const;
export const GENDERS = ['MALE', 'FEMALE', 'OTHER'] as const;
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

export class CreateStaffDto extends NewAccountInput {
  @ApiProperty({ enum: CREATABLE_STAFF_ROLES }) @IsIn(CREATABLE_STAFF_ROLES) role: (typeof CREATABLE_STAFF_ROLES)[number];
  @ApiPropertyOptional({ description: 'SUPER_ADMIN only' }) @IsOptional() @IsString() hospitalId?: string;
}

export class UserQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: Role }) @IsOptional() @IsEnum(Role) role?: Role;
}

export class UpdateProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(120) fullName?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\+?[1-9]\d{7,14}$/) phone?: string;
}

export class AllergyInput {
  @ApiProperty() @IsString() @MaxLength(100) allergen: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) reaction?: string;
}

export class FamilyHistoryInput {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() diabetes?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() hypertension?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() cancer?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() cardiac?: boolean;
}

export class PatientProfileInput {
  @ApiPropertyOptional() @IsOptional() @IsDateString() dateOfBirth?: string;
  @ApiPropertyOptional({ enum: GENDERS }) @IsOptional() @IsIn(GENDERS) gender?: string;
  @ApiPropertyOptional({ enum: BLOOD_GROUPS }) @IsOptional() @IsIn(BLOOD_GROUPS) bloodGroup?: string;
  @ApiPropertyOptional({ type: [AllergyInput] })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => AllergyInput)
  @ArrayMaxSize(50)
  allergies?: AllergyInput[];
  @ApiPropertyOptional({ type: FamilyHistoryInput })
  @IsOptional()
  @ValidateNested()
  @Type(() => FamilyHistoryInput)
  familyHistory?: FamilyHistoryInput;
}

export class RegisterPatientDto extends PatientProfileInput {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) fullName: string;
  @ApiProperty() @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/) email: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\+?[1-9]\d{7,14}$/) phone?: string;
  @ApiPropertyOptional({ type: AddressInput }) @IsOptional() @ValidateNested() @Type(() => AddressInput) address?: AddressInput;
}

export class UpdatePatientDto extends PatientProfileInput {
  @ApiPropertyOptional() @IsOptional() @Matches(/^\+?[1-9]\d{7,14}$/) phone?: string;
}
