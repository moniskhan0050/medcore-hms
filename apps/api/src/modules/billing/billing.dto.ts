import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ClaimStatus, InvoiceStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';

export class CreateInvoiceDto {
  @ApiProperty() @IsString() appointmentId: string;
  @ApiPropertyOptional({ description: 'Bill a ward/ICU stay' }) @IsOptional() @IsString() roomId?: string;
  @ApiPropertyOptional({ minimum: 1 }) @IsOptional() @IsInt() @Min(1) @Max(365) roomDays?: number;
}

export class InvoiceQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: InvoiceStatus }) @IsOptional() @IsEnum(InvoiceStatus) status?: InvoiceStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() patientId?: string;
}

export class CheckoutDto {
  @ApiProperty({ enum: ['STRIPE', 'RAZORPAY'] }) @IsIn(['STRIPE', 'RAZORPAY']) provider: 'STRIPE' | 'RAZORPAY';
}

export class CreateClaimDto {
  @ApiProperty() @IsString() invoiceId: string;
  @ApiProperty({ example: 'MediAssist TPA' }) @IsString() @MaxLength(120) tpaProvider: string;
  @ApiProperty() @IsString() @MaxLength(60) policyNumber: string;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) claimAmount: number;
}

export class ClaimStatusDto {
  @ApiProperty({ enum: ClaimStatus }) @IsEnum(ClaimStatus) status: ClaimStatus;
}

export class ClaimQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ClaimStatus }) @IsOptional() @IsEnum(ClaimStatus) status?: ClaimStatus;
}
