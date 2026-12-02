import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles, TenantId, type AuthContext } from '../../common/decorators';
import { CreateRoomDto, RoomQueryDto, UpdateRoomDto } from './hospitals.dto';
import { RoomsService } from './rooms.service';

@ApiTags('Rooms & Beds')
@ApiBearerAuth()
@Controller('rooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Roles('HOSPITAL_ADMIN', 'NURSE', 'RECEPTIONIST')
  @Get()
  list(@TenantId() hospitalId: string, @Query() q: RoomQueryDto) {
    return this.rooms.list(hospitalId, q);
  }

  @Roles('HOSPITAL_ADMIN')
  @Post()
  create(@TenantId() hospitalId: string, @Body() dto: CreateRoomDto) {
    return this.rooms.create(hospitalId, dto);
  }

  @Roles('HOSPITAL_ADMIN', 'NURSE', 'RECEPTIONIST')
  @Patch(':id')
  update(@TenantId() hospitalId: string, @Param('id') id: string, @Body() dto: UpdateRoomDto, @CurrentUser() user: AuthContext) {
    return this.rooms.update(hospitalId, id, dto, user.role);
  }
}
