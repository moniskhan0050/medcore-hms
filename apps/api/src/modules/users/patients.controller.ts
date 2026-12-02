import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { rolesFor } from '@medcore/types';
import type { Role } from '@prisma/client';
import { CurrentUser, Roles, TenantId, type AuthContext } from '../../common/decorators';
import { PaginationQueryDto } from '../../common/pagination';
import { PatientsService } from './patients.service';
import { RegisterPatientDto, UpdatePatientDto } from './users.dto';

const r = (p: Parameters<typeof rolesFor>[0]) => rolesFor(p) as Role[];

@ApiTags('Patients')
@ApiBearerAuth()
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Roles(...r('patients.register'))
  @Post()
  register(@TenantId() hospitalId: string, @Body() dto: RegisterPatientDto) {
    return this.patients.register(hospitalId, dto);
  }

  @Roles(...r('patients.read'))
  @Get()
  list(@TenantId() hospitalId: string, @Query() q: PaginationQueryDto) {
    return this.patients.list(hospitalId, q);
  }

  @Roles('PATIENT')
  @Get('me')
  me(@CurrentUser() user: AuthContext) {
    return this.patients.mine(user);
  }

  @Roles(...r('patients.read'), 'PATIENT')
  @Get(':id')
  get(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('id') id: string) {
    return this.patients.get(user, hospitalId, id);
  }

  @Roles(...r('patients.update'))
  @Patch(':id')
  update(@TenantId() hospitalId: string, @Param('id') id: string, @Body() dto: UpdatePatientDto) {
    return this.patients.update(hospitalId, id, dto);
  }
}
