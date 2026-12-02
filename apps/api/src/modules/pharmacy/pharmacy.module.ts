import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { MedicinesController, PharmacyController, SuppliersController } from './pharmacy.controller';
import { PharmacyService } from './pharmacy.service';

@Module({
  imports: [NotificationsModule],
  controllers: [MedicinesController, PharmacyController, SuppliersController],
  providers: [PharmacyService],
  exports: [PharmacyService],
})
export class PharmacyModule {}
