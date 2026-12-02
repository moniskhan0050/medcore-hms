import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { UsersModule } from '../users/users.module';
import { InsuranceController } from './insurance.controller';
import { InsuranceService } from './insurance.service';
import { InvoicesController } from './invoices.controller';
import { InvoicesService } from './invoices.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [UsersModule, NotificationsModule],
  controllers: [InvoicesController, PaymentsController, InsuranceController],
  providers: [InvoicesService, PaymentsService, InsuranceService],
})
export class BillingModule {}
