import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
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
import { ICD10_RE } from './clinical';

export class VitalsInput {
  @ApiPropertyOptional({ example: '120/80' }) @IsOptional() @Matches(/^\d{2,3}\/\d{2,3}$/) bp?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(20) @Max(250) pulse?: number;
  @ApiPropertyOptional({ description: '°C' }) @IsOptional() @IsNumber() @Min(30) @Max(45) temp?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(50) @Max(100) spo2?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(30) @Max(250) heightCm?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) @Max(400) weightKg?: number;
}

export class CreateMedicalRecordDto {
  @ApiProperty() @IsString() appointmentId: string;
  @ApiProperty({ type: VitalsInput }) @ValidateNested() @Type(() => VitalsInput) vitals: VitalsInput;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(500) chiefComplaint: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) symptoms?: string;
  @ApiPropertyOptional({ example: 'E11.9' }) @IsOptional() @Matches(ICD10_RE, { message: 'Invalid ICD-10 code' }) icd10Code?: string;
  @ApiProperty({ description: 'Confirmed diagnosis; encrypted at rest with pgcrypto' }) @IsString() @MinLength(2) @MaxLength(5000) diagnosis: string;
  @ApiPropertyOptional({ description: 'Differential diagnosis; encrypted at rest with pgcrypto' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  differentialDiagnosis?: string;
  @ApiProperty({ description: 'Encrypted at rest with pgcrypto' }) @IsString() @MinLength(2) @MaxLength(5000) treatmentPlan: string;
  @ApiPropertyOptional({ type: [String], description: 'URLs returned by POST /medical-records/attachments' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  attachments?: string[];
}

export class CreateVaccinationDto {
  @ApiProperty() @IsString() patientId: string;
  @ApiProperty() @IsString() @MaxLength(120) vaccineName: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) batchNumber?: string;
  @ApiProperty() @IsDateString() administeredAt: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() nextDueDate?: string;
}

export class CreateNursingNoteDto {
  @ApiProperty() @IsString() patientId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() roomId?: string;
  @ApiPropertyOptional({ type: VitalsInput }) @IsOptional() @ValidateNested() @Type(() => VitalsInput) vitals?: VitalsInput;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) medicationAdministered?: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(5000) wardNote: string;
}

export class NursingQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() patientId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() roomId?: string;
}
