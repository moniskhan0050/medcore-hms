import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DosageFrequency } from '@prisma/client';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsEnum, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';

export class PrescriptionItemInput {
  @ApiProperty() @IsString() medicineId: string;
  @ApiProperty({ example: '500 mg' }) @IsString() @MaxLength(50) dosage: string;
  @ApiProperty({ enum: DosageFrequency }) @IsEnum(DosageFrequency) frequency: DosageFrequency;
  @ApiProperty() @IsInt() @Min(1) @Max(365) durationDays: number;
  @ApiPropertyOptional({ example: 'Take after food' }) @IsOptional() @IsString() @MaxLength(300) instructions?: string;
}

export class CreatePrescriptionDto {
  @ApiProperty() @IsString() medicalRecordId: string;
  @ApiProperty({ type: [PrescriptionItemInput] })
  @ValidateNested({ each: true })
  @Type(() => PrescriptionItemInput)
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  items: PrescriptionItemInput[];
}

export class PrescriptionQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['pending', 'dispensed'] }) @IsOptional() @IsIn(['pending', 'dispensed']) status?: 'pending' | 'dispensed';
  @ApiPropertyOptional() @IsOptional() @IsString() patientId?: string;
}
