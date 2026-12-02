import { Body, Controller, Get, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles, TenantId, type AuthContext } from '../../common/decorators';
import { CreatePrescriptionDto, PrescriptionQueryDto } from './prescriptions.dto';
import { PrescriptionsService } from './prescriptions.service';

@ApiTags('Prescriptions')
@ApiBearerAuth()
@Controller('prescriptions')
export class PrescriptionsController {
  constructor(private readonly rx: PrescriptionsService) {}

  @Roles('DOCTOR')
  @Post()
  @ApiOperation({ summary: 'Prescribe on a medical record; PDF is rendered in the background' })
  create(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Body() dto: CreatePrescriptionDto) {
    return this.rx.create(user, hospitalId, dto);
  }

  @Roles('DOCTOR', 'PHARMACIST', 'PATIENT')
  @Get()
  list(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Query() q: PrescriptionQueryDto) {
    return this.rx.list(user, hospitalId, q);
  }

  @Roles('DOCTOR', 'PHARMACIST', 'PATIENT')
  @Get(':id')
  get(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('id') id: string) {
    return this.rx.get(user, hospitalId, id);
  }

  @Roles('DOCTOR', 'PHARMACIST', 'PATIENT')
  @Get(':id/pdf')
  @ApiProduces('application/pdf')
  @ApiOperation({ summary: 'Puppeteer HTML-to-PDF with doctor signature (patients: own only)' })
  async pdf(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('id') id: string) {
    const file = await this.rx.pdfFor(user, hospitalId, id);
    return new StreamableFile(file.body, { type: file.contentType, disposition: `inline; filename="${file.filename}"` });
  }
}
