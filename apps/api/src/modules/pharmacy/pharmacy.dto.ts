import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MedicineForm } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsEmail, IsEnum, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';
import { AddressInput } from '../hospitals/hospitals.dto';

export class CreateSupplierDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) name: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\+?[1-9]\d{7,14}$/) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional({ type: AddressInput }) @IsOptional() @ValidateNested() @Type(() => AddressInput) address?: AddressInput;
}

export class CreateMedicineDto {
  @ApiProperty() @IsString() @MaxLength(120) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) genericName?: string;
  @ApiProperty({ enum: MedicineForm }) @IsEnum(MedicineForm) form: MedicineForm;
  @ApiPropertyOptional({ default: 20 }) @IsOptional() @IsInt() @Min(0) @Max(100000) reorderLevel?: number;
}

export class CreateBatchDto {
  @ApiProperty() @IsString() @MaxLength(60) batchNumber: string;
  @ApiProperty() @IsDateString() mfgDate: string;
  @ApiProperty() @IsDateString() expiryDate: string;
  @ApiProperty() @IsInt() @Min(1) @Max(1_000_000) quantity: number;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) unitCost: number;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) mrp: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) supplierId?: string;
}

export class ExpiringQueryDto {
  @ApiPropertyOptional({ type: 'integer', default: 30, minimum: 1, maximum: 365 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(365) days = 30;
  @ApiPropertyOptional({ description: 'Also list already-expired batches with stock' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  includeExpired?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() hospitalId?: string;
}

export class MedicineQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() lowStock?: boolean;
}
