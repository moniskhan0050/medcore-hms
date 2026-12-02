import { Body, Controller, Get, Param, Patch, Post, Query, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles, TenantId, type AuthContext } from '../../common/decorators';
import { multerOptions } from '../../common/file-validation';
import { PaginationQueryDto } from '../../common/pagination';
import { CreateLabOrderDto, CreateLabTestDto, LabOrderQueryDto, LabOrderStatusDto, LabResultsDto } from './lab.dto';
import { LabService } from './lab.service';

@ApiTags('Lab')
@ApiBearerAuth()
@Controller('lab-tests')
export class LabTestsController {
  constructor(private readonly lab: LabService) {}

  @Roles('HOSPITAL_ADMIN', 'DOCTOR', 'LAB_TECHNICIAN')
  @Get()
  list(@TenantId() hospitalId: string, @Query() q: PaginationQueryDto) {
    return this.lab.listTests(hospitalId, q);
  }

  @Roles('HOSPITAL_ADMIN')
  @Post()
  create(@TenantId() hospitalId: string, @Body() dto: CreateLabTestDto) {
    return this.lab.createTest(hospitalId, dto);
  }
}

@ApiTags('Lab')
@ApiBearerAuth()
@Controller('lab-orders')
export class LabOrdersController {
  constructor(private readonly lab: LabService) {}

  @Roles('DOCTOR')
  @Post()
  create(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Body() dto: CreateLabOrderDto) {
    return this.lab.createOrder(user, hospitalId, dto);
  }

  @Roles('DOCTOR', 'LAB_TECHNICIAN', 'PATIENT', 'HOSPITAL_ADMIN', 'RECEPTIONIST')
  @Get()
  list(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Query() q: LabOrderQueryDto) {
    return this.lab.list(user, hospitalId, q);
  }

  @Roles('DOCTOR', 'LAB_TECHNICIAN', 'PATIENT', 'HOSPITAL_ADMIN', 'RECEPTIONIST')
  @Get(':id')
  get(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('id') id: string) {
    return this.lab.get(user, hospitalId, id);
  }

  @Roles('LAB_TECHNICIAN', 'RECEPTIONIST')
  @Patch(':id/status')
  @ApiOperation({ summary: 'Receive the order (SAMPLE_COLLECTED: lab tech or receptionist) or start processing (lab tech)' })
  status(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('id') id: string, @Body() dto: LabOrderStatusDto) {
    return this.lab.updateStatus(user, hospitalId, id, dto.status);
  }

  @Roles('LAB_TECHNICIAN')
  @Patch(':id/result')
  @ApiOperation({ summary: 'Enter results; abnormal values auto-flagged vs sex-specific reference range' })
  result(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('id') id: string, @Body() dto: LabResultsDto) {
    return this.lab.enterResults(user, hospitalId, id, dto);
  }

  @Roles('LAB_TECHNICIAN', 'HOSPITAL_ADMIN')
  @Patch(':id/approve')
  @ApiOperation({ summary: 'Senior approval (different technician); releases the report to the patient' })
  approve(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('id') id: string) {
    return this.lab.approve(user, hospitalId, id);
  }

  @Roles('LAB_TECHNICIAN')
  @Post(':id/report')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', multerOptions))
  upload(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('id') id: string, @UploadedFile() file: Express.Multer.File) {
    return this.lab.uploadReport(user, hospitalId, id, file);
  }

  @Roles('DOCTOR', 'LAB_TECHNICIAN', 'PATIENT', 'HOSPITAL_ADMIN')
  @Get(':id/report')
  @ApiProduces('application/pdf')
  async report(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('id') id: string) {
    const file = await this.lab.reportFile(user, hospitalId, id);
    return new StreamableFile(file.body, { type: file.contentType, disposition: `inline; filename="lab-report-${id}.pdf"` });
  }
}
