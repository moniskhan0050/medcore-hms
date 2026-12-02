import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { rolesFor } from '@medcore/types';
import type { Role } from '@prisma/client';
import { CurrentUser, Roles, TenantId, type AuthContext } from '../../common/decorators';
import { AppointmentQueryDto, CreateAppointmentDto, UpdateAppointmentStatusDto } from './appointments.dto';
import { AppointmentsService } from './appointments.service';

const r = (p: Parameters<typeof rolesFor>[0]) => rolesFor(p) as Role[];

@ApiTags('Appointments')
@ApiBearerAuth()
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Roles(...r('appointments.create'))
  @Post()
  @ApiOperation({ summary: 'Book a slot (SELECT … FOR UPDATE lock; 409 SLOT_UNAVAILABLE / PATIENT_OVERLAP)' })
  create(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Body() dto: CreateAppointmentDto) {
    return this.appointments.create(user, hospitalId, dto);
  }

  @Roles(...r('appointments.read'))
  @Get()
  list(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Query() q: AppointmentQueryDto) {
    return this.appointments.list(user, hospitalId, q);
  }

  @Roles(...r('appointments.read'))
  @Get(':id')
  get(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('id') id: string) {
    return this.appointments.get(user, hospitalId, id);
  }

  @Roles(...r('appointments.status'))
  @Patch(':id/status')
  @ApiOperation({ summary: 'PENDING → CONFIRMED → IN_PROGRESS → COMPLETED (patients may only cancel)' })
  updateStatus(
    @CurrentUser() user: AuthContext,
    @TenantId() hospitalId: string,
    @Param('id') id: string,
    @Body() dto: UpdateAppointmentStatusDto,
  ) {
    return this.appointments.updateStatus(user, hospitalId, id, dto.status);
  }
}
