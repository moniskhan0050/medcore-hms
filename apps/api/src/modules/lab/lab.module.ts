import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { UsersModule } from '../users/users.module';
import { LabOrdersController, LabTestsController } from './lab.controller';
import { LabService } from './lab.service';

@Module({
  imports: [UsersModule, NotificationsModule],
  controllers: [LabTestsController, LabOrdersController],
  providers: [LabService],
})
export class LabModule {}
