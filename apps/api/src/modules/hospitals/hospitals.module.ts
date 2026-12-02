import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DoctorsController } from './doctors.controller';
import { DoctorsService } from './doctors.service';
import { HospitalsController } from './hospitals.controller';
import { HospitalsService } from './hospitals.service';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';

@Module({
  imports: [AuthModule],
  controllers: [HospitalsController, RoomsController, DoctorsController],
  providers: [HospitalsService, RoomsService, DoctorsService],
  exports: [DoctorsService],
})
export class HospitalsModule {}
