import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles, TenantId } from '../../common/decorators';
import { CreateBatchDto, CreateMedicineDto, CreateSupplierDto, ExpiringQueryDto, MedicineQueryDto } from './pharmacy.dto';
import { PharmacyService } from './pharmacy.service';

@ApiTags('Pharmacy')
@ApiBearerAuth()
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly pharmacy: PharmacyService) {}

  @Roles('HOSPITAL_ADMIN', 'PHARMACIST')
  @Get()
  @ApiOperation({ summary: 'Pharmacy suppliers of this hospital, with address and batch count' })
  list(@TenantId() hospitalId: string) {
    return this.pharmacy.listSuppliers(hospitalId);
  }

  @Roles('HOSPITAL_ADMIN', 'PHARMACIST')
  @Post()
  create(@TenantId() hospitalId: string, @Body() dto: CreateSupplierDto) {
    return this.pharmacy.createSupplier(hospitalId, dto);
  }
}

@ApiTags('Pharmacy')
@ApiBearerAuth()
@Controller('medicines')
export class MedicinesController {
  constructor(private readonly pharmacy: PharmacyService) {}

  @Roles('HOSPITAL_ADMIN', 'DOCTOR', 'PHARMACIST')
  @Get()
  @ApiOperation({ summary: 'Inventory search with live non-expired stock' })
  list(@TenantId() hospitalId: string, @Query() q: MedicineQueryDto) {
    return this.pharmacy.listMedicines(hospitalId, q);
  }

  @Roles('HOSPITAL_ADMIN', 'DOCTOR', 'PHARMACIST')
  @Get(':id')
  get(@TenantId() hospitalId: string, @Param('id') id: string) {
    return this.pharmacy.getMedicine(hospitalId, id);
  }

  @Roles('HOSPITAL_ADMIN', 'PHARMACIST')
  @Post()
  create(@TenantId() hospitalId: string, @Body() dto: CreateMedicineDto) {
    return this.pharmacy.createMedicine(hospitalId, dto);
  }

  @Roles('HOSPITAL_ADMIN', 'PHARMACIST')
  @Post(':id/batches')
  addBatch(@TenantId() hospitalId: string, @Param('id') id: string, @Body() dto: CreateBatchDto) {
    return this.pharmacy.addBatch(hospitalId, id, dto);
  }
}

@ApiTags('Pharmacy')
@ApiBearerAuth()
@Controller('pharmacy')
export class PharmacyController {
  constructor(private readonly pharmacy: PharmacyService) {}

  @Roles('PHARMACIST')
  @Post('dispense/:rxId')
  @HttpCode(200)
  @ApiOperation({ summary: 'FIFO dispense from oldest non-expired batch; 400 if only expired stock remains' })
  dispense(@TenantId() hospitalId: string, @Param('rxId') rxId: string) {
    return this.pharmacy.dispense(hospitalId, rxId);
  }

  @Roles('PHARMACIST', 'HOSPITAL_ADMIN')
  @Get('expiring')
  expiring(@TenantId() hospitalId: string, @Query() q: ExpiringQueryDto) {
    return this.pharmacy.expiring(hospitalId, q.days, q.includeExpired);
  }
}
