import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles, TenantId } from '../../common/decorators';
import { ClaimQueryDto, ClaimStatusDto, CreateClaimDto } from './billing.dto';
import { InsuranceService } from './insurance.service';

@ApiTags('Insurance (TPA)')
@ApiBearerAuth()
@Controller('insurance-claims')
export class InsuranceController {
  constructor(private readonly insurance: InsuranceService) {}

  @Roles('RECEPTIONIST', 'ACCOUNTANT')
  @Post()
  @ApiOperation({ summary: 'Submit a TPA claim against an invoice' })
  create(@TenantId() hospitalId: string, @Body() dto: CreateClaimDto) {
    return this.insurance.create(hospitalId, dto);
  }

  @Roles('HOSPITAL_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT')
  @Get()
  list(@TenantId() hospitalId: string, @Query() q: ClaimQueryDto) {
    return this.insurance.list(hospitalId, q);
  }

  @Roles('ACCOUNTANT')
  @Patch(':id/status')
  @ApiOperation({ summary: 'SUBMITTED → UNDER_REVIEW → APPROVED | REJECTED' })
  status(@TenantId() hospitalId: string, @Param('id') id: string, @Body() dto: ClaimStatusDto) {
    return this.insurance.updateStatus(hospitalId, id, dto.status);
  }
}
