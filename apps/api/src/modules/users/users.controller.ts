import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles, TenantId, type AuthContext } from '../../common/decorators';
import { CreateStaffDto, UpdateProfileDto, UserQueryDto } from './users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Roles('SUPER_ADMIN', 'HOSPITAL_ADMIN')
  @Get()
  @ApiOperation({ summary: 'Staff directory (HA: own hospital)' })
  list(@TenantId() hospitalId: string | undefined, @Query() q: UserQueryDto) {
    return this.users.list(hospitalId, q);
  }

  @Roles('SUPER_ADMIN', 'HOSPITAL_ADMIN')
  @Post()
  @ApiOperation({ summary: 'Create a staff account (SA may create HOSPITAL_ADMIN)' })
  create(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string | undefined, @Body() dto: CreateStaffDto) {
    return this.users.createStaff(user, hospitalId, dto);
  }

  @Patch('me')
  updateMe(@CurrentUser() user: AuthContext, @Body() dto: UpdateProfileDto) {
    return this.users.updateProfile(user.id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'SA: any · HA: own hospital · others: self only' })
  get(@CurrentUser() user: AuthContext, @Param('id') id: string) {
    return this.users.get(user, id);
  }

  @Roles('SUPER_ADMIN', 'HOSPITAL_ADMIN')
  @Delete(':id')
  deactivate(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string | undefined, @Param('id') id: string) {
    return this.users.deactivate(user, hospitalId, id);
  }
}
