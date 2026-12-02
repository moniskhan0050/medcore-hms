import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LabOrderStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsIn, IsNumber, IsOptional, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';

export class CreateLabTestDto {
  @ApiProperty() @IsString() @MaxLength(120) name: string;
  @ApiProperty({ example: 'g/dL' }) @IsString() @MaxLength(30) unit: string;
  @ApiProperty({ example: '13.0-17.5' }) @IsString() @MaxLength(40) referenceRangeMale: string;
  @ApiProperty({ example: '12.0-15.5' }) @IsString() @MaxLength(40) referenceRangeFemale: string;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) price: number;
}

export class CreateLabOrderDto {
  @ApiProperty() @IsString() medicalRecordId: string;
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @IsString({ each: true }) labTestIds: string[];
}

export class LabOrderStatusDto {
  @ApiProperty({ enum: ['SAMPLE_COLLECTED', 'PROCESSING'] }) @IsIn(['SAMPLE_COLLECTED', 'PROCESSING']) status: 'SAMPLE_COLLECTED' | 'PROCESSING';
}

export class LabResultInput {
  @ApiProperty() @IsString() labTestItemId: string;
  @ApiProperty({ example: '11.2' }) @IsString() @MaxLength(60) resultValue: string;
}

export class LabResultsDto {
  @ApiProperty({ type: [LabResultInput] })
  @ValidateNested({ each: true })
  @Type(() => LabResultInput)
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  results: LabResultInput[];
}

export class LabOrderQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: LabOrderStatus }) @IsOptional() @IsEnum(LabOrderStatus) status?: LabOrderStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() patientId?: string;
}
