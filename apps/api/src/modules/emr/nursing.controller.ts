import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles, TenantId, type AuthContext } from '../../common/decorators';
import { CreateNursingNoteDto, NursingQueryDto } from './emr.dto';
import { NursingService } from './nursing.service';

@ApiTags('Nursing')
@ApiBearerAuth()
@Controller('nursing-notes')
export class NursingController {
  constructor(private readonly nursing: NursingService) {}

  @Roles('DOCTOR', 'NURSE')
  @Post()
  @ApiOperation({ summary: 'Ward vitals & medication administration note' })
  create(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Body() dto: CreateNursingNoteDto) {
    return this.nursing.create(user, hospitalId, dto);
  }

  @Roles('DOCTOR', 'NURSE')
  @Get()
  list(@TenantId() hospitalId: string, @Query() q: NursingQueryDto) {
    return this.nursing.list(hospitalId, q);
  }
}
