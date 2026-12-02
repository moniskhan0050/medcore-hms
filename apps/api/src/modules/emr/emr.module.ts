import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { EmrController, Icd10Controller, VaccinationsController } from './emr.controller';
import { EmrService } from './emr.service';
import { NursingController } from './nursing.controller';
import { NursingService } from './nursing.service';

@Module({
  imports: [UsersModule],
  controllers: [EmrController, VaccinationsController, Icd10Controller, NursingController],
  providers: [EmrService, NursingService],
  exports: [EmrService],
})
export class EmrModule {}
