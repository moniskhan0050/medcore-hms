import { Module } from '@nestjs/common';
import { DevOutboxController, NotificationsController } from './notifications.controller';
import { NotificationsGateway } from './notifications.gateway';
import { NotificationsService } from './notifications.service';
import { EmailService, SmsService } from './transports';

@Module({
  controllers: [NotificationsController, DevOutboxController],
  providers: [NotificationsService, NotificationsGateway, EmailService, SmsService],
  exports: [NotificationsService, EmailService, SmsService],
})
export class NotificationsModule {}
