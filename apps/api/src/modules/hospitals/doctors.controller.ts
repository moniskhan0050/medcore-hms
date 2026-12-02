import { Body, Controller, Get, Param, Patch, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { rolesFor } from '@medcore/types';
import type { Role } from '@prisma/client';
import { CurrentUser, Roles, TenantId, type AuthContext } from '../../common/decorators';
import { multerOptions } from '../../common/file-validation';
import { DoctorsService } from './doctors.service';
import { CreateDoctorDto, DoctorQueryDto, SetAvailabilityDto, SlotsQueryDto, UpdateDoctorDto } from './hospitals.dto';

const r = (p: Parameters<typeof rolesFor>[0]) => rolesFor(p) as Role[];

@ApiTags('Doctors')
@ApiBearerAuth()
@Controller('doctors')
export class DoctorsController {
  constructor(private readonly doctors: DoctorsService) {}

  @Roles(...r('doctors.read'))
  @Get()
  @ApiOperation({ summary: 'Doctors of the caller’s hospital (SUPER_ADMIN: any, via ?hospitalId)' })
  list(@TenantId() hospitalId: string | undefined, @Query() q: DoctorQueryDto) {
    return this.doctors.list(hospitalId, q);
  }

  @Roles('DOCTOR')
  @Put('me/signature')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', multerOptions))
  uploadSignature(@CurrentUser() user: AuthContext, @UploadedFile() file: Express.Multer.File) {
    return this.doctors.uploadSignature(user, file);
  }

  @Roles(...r('doctors.read'))
  @Get(':id')
  get(@TenantId() hospitalId: string | undefined, @Param('id') id: string) {
    return this.doctors.get(hospitalId, id);
  }

  @Roles(...r('doctors.read'))
  @Get(':id/slots')
  @ApiOperation({ summary: 'Bookable slots for a date (Redis cached, 60s TTL)' })
  slots(@TenantId() hospitalId: string | undefined, @Param('id') id: string, @Query() q: SlotsQueryDto) {
    return this.doctors.slots(hospitalId, id, q.date);
  }

  @Roles(...r('doctors.manage'))
  @Post()
  create(@TenantId() hospitalId: string, @Body() dto: CreateDoctorDto) {
    return this.doctors.create(hospitalId, dto);
  }

  @Roles(...r('doctors.manage'))
  @Patch(':id')
  update(@TenantId() hospitalId: string, @Param('id') id: string, @Body() dto: UpdateDoctorDto) {
    return this.doctors.update(hospitalId, id, dto);
  }

  @Roles(...r('doctors.availability'))
  @Put(':id/availability')
  setAvailability(
    @TenantId() hospitalId: string,
    @CurrentUser() user: AuthContext,
    @Param('id') id: string,
    @Body() dto: SetAvailabilityDto,
  ) {
    return this.doctors.setAvailability(hospitalId, user, id, dto);
  }
}
