import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { rolesFor } from '@medcore/types';
import type { Role } from '@prisma/client';
import { Public, Roles } from '../../common/decorators';
import { PaginationQueryDto } from '../../common/pagination';
import { CreateDepartmentDto, CreateHospitalDto, VerifyHospitalDto } from './hospitals.dto';
import { HospitalsService } from './hospitals.service';

const r = (p: Parameters<typeof rolesFor>[0]) => rolesFor(p) as Role[];

@ApiTags('Hospitals')
@ApiBearerAuth()
@Controller('hospitals')
export class HospitalsController {
  constructor(private readonly hospitals: HospitalsService) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'Verified hospitals for the patient registration form' })
  listPublic() {
    return this.hospitals.listPublic();
  }

  @Roles('SUPER_ADMIN')
  @Get()
  list(@Query() q: PaginationQueryDto) {
    return this.hospitals.list(q);
  }

  @Roles('SUPER_ADMIN')
  @Post()
  @ApiOperation({ summary: 'Onboard a hospital with its first HOSPITAL_ADMIN' })
  create(@Body() dto: CreateHospitalDto) {
    return this.hospitals.create(dto);
  }

  @Roles('SUPER_ADMIN')
  @Patch(':id/verify')
  verify(@Param('id') id: string, @Body() dto: VerifyHospitalDto) {
    return this.hospitals.setVerified(id, dto.isVerified);
  }

  @Roles(...r('departments.read'))
  @Get(':hospitalId/departments')
  departments(@Param('hospitalId') hospitalId: string) {
    return this.hospitals.departments(hospitalId);
  }

  @Roles(...r('departments.manage'))
  @Post(':hospitalId/departments')
  createDepartment(@Param('hospitalId') hospitalId: string, @Body() dto: CreateDepartmentDto) {
    return this.hospitals.createDepartment(hospitalId, dto);
  }
}
