import { Controller, Get, NotFoundException, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeController, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { notFound } from '../../common/app-exception';
import { CurrentUser, Public, type AuthContext } from '../../common/decorators';
import { env } from '../../common/env';
import { Paginated, PaginationQueryDto, skipTake } from '../../common/pagination';
import { PrismaService } from '../../common/prisma.service';
import { EmailService } from './transports';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

  /** Own notifications only (every role). */
  @Get('me')
  async mine(@CurrentUser() user: AuthContext, @Query() q: PaginationQueryDto) {
    const where = { userId: user.id };
    const [rows, total, unread] = await Promise.all([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, ...skipTake(q) }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { ...where, isRead: false } }),
    ]);
    const page = Paginated.of(rows, total, q);
    return new Paginated(rows, { ...page.meta, unread } as typeof page.meta);
  }

  @Patch(':id/read')
  async markRead(@CurrentUser() user: AuthContext, @Param('id') id: string) {
    const res = await this.prisma.notification.updateMany({ where: { id, userId: user.id }, data: { isRead: true } });
    if (!res.count) throw notFound('Notification');
    return { id };
  }

  @Patch('read-all')
  async markAll(@CurrentUser() user: AuthContext) {
    const res = await this.prisma.notification.updateMany({ where: { userId: user.id, isRead: false }, data: { isRead: true } });
    return { id: user.id, updated: res.count };
  }
}

/** Development-only mailbox so OTP / reset emails can be read without an email provider. */
@ApiExcludeController()
@SkipThrottle()
@Controller('dev')
export class DevOutboxController {
  constructor(private readonly email: EmailService) {}

  @Public()
  @Get('outbox')
  outbox(@Query('to') to?: string) {
    if (env.isProd) throw new NotFoundException();
    return this.email.outbox.filter((m) => !to || m.to === to.toLowerCase());
  }
}
