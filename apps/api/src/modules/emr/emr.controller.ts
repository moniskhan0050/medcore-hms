import { Body, Controller, Get, Param, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles, TenantId, type AuthContext } from '../../common/decorators';
import { multerOptions } from '../../common/file-validation';
import { CreateMedicalRecordDto, CreateVaccinationDto } from './emr.dto';
import { EmrService } from './emr.service';

@ApiTags('EMR')
@ApiBearerAuth()
@Controller('medical-records')
export class EmrController {
  constructor(private readonly emr: EmrService) {}

  @Roles('DOCTOR')
  @Post()
  @ApiOperation({ summary: 'Append-only encounter note (auto BMI, ICD-10, pgcrypto-encrypted diagnosis/plan)' })
  create(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Body() dto: CreateMedicalRecordDto) {
    return this.emr.create(user, hospitalId, dto);
  }

  @Roles('DOCTOR')
  @Post('attachments')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a scan/report (PDF or image, ≤20MB, MIME + magic-byte validated)' })
  @UseInterceptors(FileInterceptor('file', multerOptions))
  upload(@TenantId() hospitalId: string, @UploadedFile() file: Express.Multer.File) {
    return this.emr.uploadAttachment(hospitalId, file);
  }

  @Roles('DOCTOR', 'NURSE', 'PATIENT')
  @Get(':patientId')
  @ApiOperation({ summary: 'Patient chart (patients: own record only)' })
  chart(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('patientId') patientId: string) {
    return this.emr.chart(user, hospitalId, patientId);
  }
}

@ApiTags('EMR')
@ApiBearerAuth()
@Controller('vaccinations')
export class VaccinationsController {
  constructor(private readonly emr: EmrService) {}

  @Roles('DOCTOR', 'NURSE')
  @Post()
  create(@TenantId() hospitalId: string, @Body() dto: CreateVaccinationDto) {
    return this.emr.addVaccination(hospitalId, dto);
  }
}

@ApiTags('EMR')
@ApiBearerAuth()
@Controller('icd10')
export class Icd10Controller {
  constructor(private readonly emr: EmrService) {}

  @Roles('DOCTOR')
  @Get()
  @ApiQuery({ name: 'search', required: false, example: 'diabetes' })
  search(@Query('search') search?: string) {
    return this.emr.searchIcd10(search);
  }
}
